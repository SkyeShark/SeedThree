// The octahedral impostor of a SeedThree plant as plain functions, the same in every engine's shader. There is nothing of an
// engine in here: textures and numbers come in as arguments, and everything happens in the plant's own frame (right-handed,
// y up, metres, its foot at the origin). A shader brings its camera and its sun into that frame, and takes the positions and
// normals it gets out of it again. SeedThree's docs/engine-export.md describes the layout and every number.
//
// One quad is drawn, across the plant's sphere and facing the camera:
//   for each corner  SeedThreeQuad       where it stands
//                    SeedThreeAtSwitch, SeedThreeTone    the same for the whole plant
//   for each pixel   SeedThreeSurfaceAt  colour, opacity, normal and position of what the pixel sees
//                    SeedThreeRoughness, SeedThreeSheen, SeedThreeMany, SeedThreeShine, SeedThreeOwnShade     what its light needs besides
// Lengths are counted in radii of the sphere from its centre. `eye` is the camera in that measure with w = 1, or, for a
// parallel view and for the sun that draws its shadow map, the direction toward it with w = 0.

#ifndef SEEDTHREE_IMPOSTOR_INCLUDED
#define SEEDTHREE_IMPOSTOR_INCLUDED

struct SeedThreeImpostor // the numbers of the plant's ..._impostor.json
{
    float3 center;       // the sphere that every view frames
    float radius;
    float grid;          // views along one side of the atlas
    float frameSize;     // texels along one side of a view
    float maxMip;        // the deepest mip level to read: further down the views run into each other
    float limbs;         // 0 for a crown of leaves; for a plant of few, clear limbs 1, and 2 where they are bare
    float snow;          // how much lies on it, 0 to 1
    float vDown;         // 1 where v runs down from a texture's first row (Unreal), 0 where it runs up from its last (Unity)
};

// ---- the layout ----

// The directions above a plant laid out on a square, -1 to 1 (hemi-octahedral): the horizon along its edge, straight up in its
// middle. Directions below the horizon count as on it.
float2 SeedThreeEncode(float3 d)
{
    float2 p = d.xz / max(abs(d.x) + abs(d.z) + max(d.y, 0.0), 1e-6);
    return float2(p.x + p.y, p.x - p.y);
}

float3 SeedThreeDecode(float2 e)
{
    float2 p = float2(e.x + e.y, e.x - e.y) * 0.5;
    return normalize(float3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y));
}

// The axes of the view in a cell of the grid (column from the left, row from the bottom), as the rows of a matrix: to the right
// in its picture, up in it, and out of it, toward where it was taken from.
float3x3 SeedThreeView(float2 cell, float grid)
{
    float3 toward = SeedThreeDecode(cell / (grid - 1.0) * 2.0 - 1.0);
    float aside = length(toward.xz);
    float3 right = aside > 1e-5 ? float3(toward.z, 0.0, -toward.x) / aside : float3(1.0, 0.0, 0.0);
    return float3x3(right, cross(toward, right), toward);
}

struct SeedThreeViews
{
    float2 a, b, c;      // the cells of three views
    float3 weight;       // their weights: 1 together, and without a step wherever the camera goes
};

// The three views around a direction (from the sphere's centre toward the camera, a unit vector).
SeedThreeViews SeedThreeViewsToward(float3 d, float grid)
{
    float2 at = saturate(SeedThreeEncode(d) * 0.5 + 0.5) * (grid - 1.0);
    float2 cell = min(floor(at), grid - 2.0), f = at - cell;
    bool beyond = f.x + f.y > 1.0; // in the far one of the cell's two triangles
    SeedThreeViews v;
    v.a = beyond ? cell + 1.0 : cell;
    v.b = cell + (beyond ? float2(0.0, 1.0) : float2(1.0, 0.0));
    v.c = cell + (beyond ? float2(1.0, 0.0) : float2(0.0, 1.0));
    v.weight = beyond ? float3(f.x + f.y - 1.0, 1.0 - f.x, 1.0 - f.y) : float3(1.0 - f.x - f.y, f.x, f.y);
    return v;
}

// ---- the whole plant ----

// A corner (-1 to 1) of the quad.
float3 SeedThreeQuad(float4 eye, float2 corner)
{
    float3 d = normalize(eye.xyz);
    float aside = length(d.xz);
    float3 right = aside > 1e-4 ? float3(d.z, 0.0, -d.x) / aside : float3(1.0, 0.0, 0.0);
    return (right * corner.x + cross(d, right) * corner.y) * 1.02;
}

// At its switch the impostor has the density of the level it takes over from and reads a mip level finer than a pixel would,
// as mottled as real leaves; both ease off over the next quarter of the distance. x: a factor on its coverage, y: levels finer.
float2 SeedThreeAtSwitch(float away, float switchDistance, float coverGain)
{
    float past = smoothstep(switchDistance, switchDistance * 1.25 + 1e-4, away);
    return float2(lerp(coverGain, 1.0, past), 1.0 - past);
}

// The tone over the cosine c between the camera and the sun, both seen from the plant: straight lines between six knots, two in
// each float4 (cosine, value, cosine, value). One surface a pixel shades itself less than layers of leaves do.
float SeedThreeTone(float c, float4 k01, float4 k23, float4 k45)
{
    float y = lerp(k01.y, k01.w, saturate((c - k01.x) / (k01.z - k01.x)));
    y = lerp(y, k23.y, saturate((c - k01.z) / (k23.x - k01.z)));
    y = lerp(y, k23.w, saturate((c - k23.x) / (k23.z - k23.x)));
    y = lerp(y, k45.y, saturate((c - k23.z) / (k45.x - k23.z)));
    return lerp(y, k45.w, saturate((c - k45.x) / (k45.z - k45.x)));
}

// ---- reading ----

// A place in a view's picture (0 to 1 from its lower left) as texture coordinates: half a texel of the level read inside the
// view's edge, or the neighbour bleeds in.
float2 SeedThreeUV(SeedThreeImpostor p, float2 cell, float2 at, float lod)
{
    float inset = 0.5 * exp2(lod) / p.frameSize;
    float2 uv = (cell + clamp(at, inset, 1.0 - inset)) / p.grid;
    return float2(uv.x, p.vDown > 0.5 ? 1.0 - uv.y : uv.y);
}

// Where a ray meets the picture of a view. The ray goes through a place `on` it, along `ray`. xy: the place in the picture, zw:
// how far that place moves for each picture's width (two radii) that the surface stands above the picture's plane.
float4 SeedThreeOnView(float3x3 view, float3 on, float3 ray)
{
    float3 from = mul(view, on), along = mul(view, normalize(ray));
    float2 slope = along.xy / min(along.z, -0.05);
    return float4((from.xy - slope * from.z) * 0.5 + 0.5, slope);
}

struct SeedThreeLook     // what one view shows
{
    float2 cell, at;     // the view, and the place in its picture
    float4 color;        // the texel of the albedo atlas: linear colour, coverage
    float4 relief;       // the texel of the normal and depth atlas
};

// The height read where the ray meets the picture's plane moves the place along the ray onto the surface (parallax). Among many
// leaves this one step finds one. A limb a few texels wide that stands off the plane it would walk past: there the ray is
// followed through the heights, nearest first, to the first surface that it meets from the front, or from the side as long as
// it is no deeper behind the front than a limb is thick.
SeedThreeLook SeedThreeLookInto(SeedThreeImpostor p, Texture2D albedo, Texture2D normalDepth, SamplerState trilinear,
    float2 cell, float4 eye, float3 quad, float lod)
{
    float4 on = SeedThreeOnView(SeedThreeView(cell, p.grid), quad, quad * eye.w - eye.xyz);
    float height = normalDepth.SampleLevel(trilinear, SeedThreeUV(p, cell, on.xy, lod), lod).b - 0.5;
    if (p.limbs > 0.0)
    {
        const float halfStep = 0.5 / 12.0, limb = 0.03;
        [loop] for (int i = 0; i < 12; i++)
        {
            float h = 0.5 - halfStep * (2 * i + 1);
            float2 uv = SeedThreeUV(p, cell, on.xy + on.zw * h, lod);
            float front = normalDepth.SampleLevel(trilinear, uv, lod).b - 0.5;
            if (h < front + halfStep && h > front - limb && albedo.SampleLevel(trilinear, uv, lod).a > 0.25)
            {
                height = clamp(front, h - halfStep, h + halfStep);
                break;
            }
        }
    }
    SeedThreeLook look;
    look.cell = cell;
    look.at = on.xy + on.zw * height;
    float2 found = SeedThreeUV(p, cell, look.at, lod);
    look.color = albedo.SampleLevel(trilinear, found, lod);
    look.relief = normalDepth.SampleLevel(trilinear, found, lod);
    return look;
}

// ---- what a pixel sees ----

// A random number, 0 to 1, of a pixel or a texel.
float SeedThreeRandom(float2 place)
{
    uint s = ((uint)place.x + (uint)place.y * 8192u) * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (float)((w >> 22u) ^ w) / 4294967296.0;
}

// Which of the three views a pixel shows (0, 1, 2), for a random number of its own: each with a chance in proportion to the cube
// of its weight, so that the nearest has most of the pixels (three slightly different pictures always mixed are a grain, on
// trunks above all). Their shares lie side by side in the atlas's order, which is a, b, c or, in the far triangle of a cell,
// c, b, a. So no pixel changes its pick where one view leaves and another enters: both have no share there.
int SeedThreePick(SeedThreeViews v, float random)
{
    bool beyond = v.a.y > v.c.y;
    float3 cube = v.weight * v.weight * v.weight;
    float at = random * (cube.x + cube.y + cube.z), first = beyond ? cube.z : cube.x;
    return at < first ? (beyond ? 2 : 0) : at < first + cube.y ? 1 : (beyond ? 0 : 2);
}

// Snow lies where nothing stands above: a hand's breadth higher this picture shows sky, or some part far behind.
float SeedThreeSnow(SeedThreeImpostor p, Texture2D albedo, Texture2D normalDepth, SamplerState trilinear,
    SeedThreeLook look, float up, float lod)
{
    float leaf = smoothstep(0.004, 0.03, look.relief.a), metres = lerp(0.05, lerp(0.1, 0.24, leaf), p.snow);
    float2 over = SeedThreeUV(p, look.cell, look.at + float2(0.0, SeedThreeView(look.cell, p.grid)[1].y * metres / (2.0 * p.radius)), lod);
    float behind = (look.relief.b - normalDepth.SampleLevel(trilinear, over, lod).b) * 2.0 * p.radius;
    float above = albedo.SampleLevel(trilinear, over, lod).a * (1.0 - smoothstep(0.2, 0.5, behind));
    // (leaves catch it whichever way they turn, bare skin where it looks up)
    float lies = p.limbs > 1.0 ? smoothstep(0.15, 0.6, up) : smoothstep(-0.3, 0.4, up) * 0.6 + 0.4;
    float dust = smoothstep(0.6, 1.0, up) * p.snow * lerp(0.4, 0.12, leaf);
    return min((1.0 - smoothstep(0.25, 0.6, above)) * lies + dust, 0.95) * min(p.snow * 8.0, 1.0);
}

struct SeedThreeSurface
{
    float3 color;        // linear
    float opacity;       // how much of the pixel it fills, for alpha to coverage; without that, draw it where this is over 0.5
    float3 normal;
    float leaf;          // how much of the light behind it comes through, 0 to 1 of `transmission`; none through bark
    float3 position;     // from the sphere's centre, in radii
    float lod;           // the mip level it was read from
};

// quad, dx, dy: the place on the quad, and how it changes to the next pixel (ddx, ddy); atSwitch: SeedThreeAtSwitch, or (1, 0) in a
// shadow map; random: a number of the pixel's own, 0 to 1.
SeedThreeSurface SeedThreeSurfaceAt(SeedThreeImpostor p, Texture2D albedo, Texture2D normalDepth, SamplerState trilinear,
    float4 eye, float3 quad, float3 dx, float3 dy, float2 atSwitch, float random)
{
    SeedThreeViews v = SeedThreeViewsToward(normalize(eye.xyz), p.grid);
    float texels = max(max(length(dx), length(dy)) * 0.5 * p.frameSize, 1e-4); // of a picture across one pixel
    float lod = clamp(log2(texels) - atSwitch.y, 0.0, p.maxMip);
    float crisp = max(1.0 / texels, 1.0); // magnified, coverage is sharpened to keep the edges crisp
    SeedThreeSurface s;
    SeedThreeLook look;
    if (p.limbs > 0.0)
    {
        // Once the rays have been followed, clear limbs stand in the same place in all three pictures: a pixel is the plant's as
        // far as they agree. The nearest picture has by far the most votes, so its leaves show, and the next takes over smoothly.
        SeedThreeLook a = SeedThreeLookInto(p, albedo, normalDepth, trilinear, v.a, eye, quad, lod);
        SeedThreeLook b = SeedThreeLookInto(p, albedo, normalDepth, trilinear, v.b, eye, quad, lod);
        SeedThreeLook c = SeedThreeLookInto(p, albedo, normalDepth, trilinear, v.c, eye, quad, lod);
        float3 votes = v.weight * v.weight * v.weight;
        votes *= votes;
        float3 part = saturate((float3(a.color.a, b.color.a, c.color.a) - 0.38) * crisp + 0.38) * votes / (votes.x + votes.y + votes.z);
        float cover = part.x + part.y + part.z;
        look = a;
        if (part.y > max(part.x, part.z)) look = b;
        else if (part.z > part.x) look = c;
        s.color = (a.color.rgb * part.x + b.color.rgb * part.y + c.color.rgb * part.z) / max(cover, 1e-4);
        s.normal = normalize(SeedThreeDecode(a.relief.rg * 2.0 - 1.0) * part.x + SeedThreeDecode(b.relief.rg * 2.0 - 1.0) * part.y
            + SeedThreeDecode(c.relief.rg * 2.0 - 1.0) * part.z + float3(0.0, 1e-5, 0.0));
        s.opacity = saturate((cover * atSwitch.x - 0.12) * 1.3);
    }
    else
    {
        // Leaves stand anywhere: each pixel shows one of the pictures. Each texel of it is drawn where its coverage beats a
        // threshold of its own, so that a far crown stays a speckle of the right density, which belongs to the plant and moves with it.
        int pick = SeedThreePick(v, random);
        look = SeedThreeLookInto(p, albedo, normalDepth, trilinear, pick == 0 ? v.a : pick == 1 ? v.b : v.c, eye, quad, lod);
        float2 texel = floor((look.cell + saturate(look.at)) * p.frameSize);
        float cover = saturate((look.color.a - 0.38) * crisp + 0.38) * atSwitch.x;
        s.color = look.color.rgb;
        s.normal = SeedThreeDecode(look.relief.rg * 2.0 - 1.0);
        // Bark is drawn by its coverage itself: a trunk one or two texels wide would come apart into dots.
        s.opacity = lerp(saturate((cover - 0.12) * 1.3), saturate((cover - SeedThreeRandom(texel) * 0.875 - 0.0625) * 8.0 + 0.5),
            smoothstep(0.004, 0.03, look.relief.a));
    }
    s.leaf = look.relief.a;
    s.lod = lod;
    s.position = mul(float3(look.at, look.relief.b) * 2.0 - 1.0, SeedThreeView(look.cell, p.grid));
    if (p.snow > 0.0)
        s.color = lerp(s.color, float3(0.80, 0.83, 0.87), SeedThreeSnow(p, albedo, normalDepth, trilinear, look, s.normal.y, lod));
    return s;
}

// ---- its light ----

// A texel of a deeper level averages the normals of many leaves: what the filter took from them the roughness gives back.
// roughness: `roughness` and `farRoughness`.
float SeedThreeRoughness(float2 roughness, float lod)
{
    return sqrt(lerp(roughness.x * roughness.x, roughness.y * roughness.y, saturate(lod / 3.0)));
}

// What the skin of a leaf throws back like a mirror, a factor on the sun and the cosine at which it falls in: GGX, with the
// Fresnel rise toward grazing light that lets a crown before the sun shine. For engines whose own light leaves that rise out.
float SeedThreeSheen(float3 toCamera, float3 toSun, float3 normal, float roughness)
{
    float3 between = normalize(toCamera + toSun);
    float nl = saturate(dot(normal, toSun)), nv = saturate(dot(normal, toCamera));
    float nh = saturate(dot(normal, between)), vh = saturate(dot(toCamera, between));
    float a2 = roughness * roughness * roughness * roughness, spread = nh * nh * (a2 - 1.0) + 1.0;
    float seen = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 1e-4);
    return (0.04 + 0.96 * pow(1.0 - vh, 5.0)) * seen * a2 / (3.14159265 * spread * spread);
}

// The same from leaves of every lean seen as one, a factor on the sun alone: wherever one stands some of them throw it at the
// viewer, evenly over the lit side of the crown (by the crown's one round normal it gathers in a white patch at its rim).
float SeedThreeMany(float3 toCamera, float3 toSun, float3 normal)
{
    float between = sqrt((clamp(dot(toCamera, toSun), -1.0, 1.0) + 1.0) * 0.5);
    return (0.04 + 0.96 * pow(1.0 - between, 5.0)) / (4.0 * 3.14159265) * saturate(dot(normal, toSun) * 2.0 + 0.5);
}

// The light that comes through a leaf, a factor on `transmission` x leaf x the sun: most with the sun behind it, a little on
// every side. translucency: ambient, distortion, power, scale.
float SeedThreeShine(float3 toCamera, float3 toSun, float3 normal, float4 translucency)
{
    float straight = saturate(-dot(toCamera, normalize(toSun + normal * translucency.y)));
    return pow(max(straight, 1e-4), translucency.z) * translucency.w + translucency.x;
}

// Where no shadow map reaches, the crown's own ball stands in for the shadow it throws on itself: the share of the sun that
// arrives at a place in it. 0.8 on the side in the sun, and on the far side what comes through, less the denser the crown.
// (A plant's shadow floor holds for this as for a shadow it receives.)
float SeedThreeOwnShade(float3 position, float3 toSun, float opacity)
{
    float dense = saturate((opacity - 0.3) / 0.42);
    return lerp(0.25 - 0.17 * dense, 0.8, smoothstep(-0.6 + 0.25 * dense, 0.6, dot(position, toSun)));
}

#endif
