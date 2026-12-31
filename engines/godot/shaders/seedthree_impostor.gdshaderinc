// The octahedral impostor of a SeedThree plant as plain functions: engines/shared/seedthree_impostor.hlsl of the repository in
// Godot's shading language, function by function under the same names. Everything happens in the plant's own frame (y up, its
// foot at the origin), lengths are counted in radii of its sphere from the sphere's centre. SeedThree's docs/engine-export.md
// describes the layout and every number.
//
// `eye` is the camera in that measure with w = 1, or, for a parallel view and for the sun that draws its shadow map, the
// direction toward it with w = 0.

struct SeedThreeImpostor // the numbers of the plant's ..._impostor.json
{
	float radius;     // of the sphere that every view frames, metres
	float grid;       // views along one side of the atlas
	float frame_size; // texels along one side of a view
	float max_mip;    // the deepest mip level to read: further down the views run into each other
	float limbs;      // 0 for a crown of leaves; for a plant of few, clear limbs 1, and 2 where they are bare
	float snow;       // how much lies on it, 0 to 1
};

// ---- the layout ----

// The directions above a plant laid out on a square, -1 to 1 (hemi-octahedral): the horizon along its edge, straight up in its
// middle. Directions below the horizon count as on it.
vec2 SeedThreeEncode(vec3 d) {
	vec2 p = d.xz / max(abs(d.x) + abs(d.z) + max(d.y, 0.0), 1e-6);
	return vec2(p.x + p.y, p.x - p.y);
}

vec3 SeedThreeDecode(vec2 e) {
	vec2 p = vec2(e.x + e.y, e.x - e.y) * 0.5;
	return normalize(vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y));
}

// The axes of the view in a cell of the grid (column from the left, row from the bottom), as the columns of a matrix: to the
// right in its picture, up in it, and out of it, toward where it was taken from.
mat3 SeedThreeView(vec2 cell, float grid) {
	vec3 toward = SeedThreeDecode(cell / (grid - 1.0) * 2.0 - 1.0);
	float aside = length(toward.xz);
	vec3 right = aside > 1e-5 ? vec3(toward.z, 0.0, -toward.x) / aside : vec3(1.0, 0.0, 0.0);
	return mat3(right, cross(toward, right), toward);
}

struct SeedThreeViews
{
	vec2 a, b, c; // the cells of three views
	vec3 weight;  // their weights: 1 together, and without a step wherever the camera goes
};

// The three views around a direction (from the sphere's centre toward the camera, a unit vector).
SeedThreeViews SeedThreeViewsToward(vec3 d, float grid) {
	vec2 at = clamp(SeedThreeEncode(d) * 0.5 + 0.5, 0.0, 1.0) * (grid - 1.0);
	vec2 cell = min(floor(at), grid - 2.0), f = at - cell;
	bool beyond = f.x + f.y > 1.0; // in the far one of the cell's two triangles
	SeedThreeViews v;
	v.a = beyond ? cell + 1.0 : cell;
	v.b = cell + (beyond ? vec2(0.0, 1.0) : vec2(1.0, 0.0));
	v.c = cell + (beyond ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
	v.weight = beyond ? vec3(f.x + f.y - 1.0, 1.0 - f.x, 1.0 - f.y) : vec3(1.0 - f.x - f.y, f.x, f.y);
	return v;
}

// ---- the whole plant ----

// A corner (-1 to 1) of the quad.
vec3 SeedThreeQuad(vec4 eye, vec2 corner) {
	vec3 d = normalize(eye.xyz);
	float aside = length(d.xz);
	vec3 right = aside > 1e-4 ? vec3(d.z, 0.0, -d.x) / aside : vec3(1.0, 0.0, 0.0);
	return (right * corner.x + cross(d, right) * corner.y) * 1.02;
}

// At its switch the impostor has the density of the level it takes over from and reads a mip level finer than a pixel would,
// as mottled as real leaves; both ease off over the next quarter of the distance. x: a factor on its coverage, y: levels finer.
vec2 SeedThreeAtSwitch(float away, float switch_distance, float cover_gain) {
	float past = smoothstep(switch_distance, switch_distance * 1.25 + 1e-4, away);
	return vec2(mix(cover_gain, 1.0, past), 1.0 - past);
}

// The tone over the cosine c between the camera and the sun, both seen from the plant: straight lines between six knots, two in
// each vec4 (cosine, value, cosine, value). One surface a pixel shades itself less than layers of leaves do.
float SeedThreeTone(float c, vec4 k01, vec4 k23, vec4 k45) {
	float y = mix(k01.y, k01.w, clamp((c - k01.x) / (k01.z - k01.x), 0.0, 1.0));
	y = mix(y, k23.y, clamp((c - k01.z) / (k23.x - k01.z), 0.0, 1.0));
	y = mix(y, k23.w, clamp((c - k23.x) / (k23.z - k23.x), 0.0, 1.0));
	y = mix(y, k45.y, clamp((c - k23.z) / (k45.x - k23.z), 0.0, 1.0));
	return mix(y, k45.w, clamp((c - k45.x) / (k45.z - k45.x), 0.0, 1.0));
}

// ---- reading ----

// Godot's Compatibility renderer hands a shader the colours of a picture as they are stored, in sRGB, and takes ALBEDO like that. The
// light is linear in it as in the others, and so is everything here: SeedThreeTexel after reading a colour, SeedThreeAlbedo before writing.
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
vec4 SeedThreeTexel(vec4 texel) {
	return vec4(mix(pow((texel.rgb + 0.055) / 1.055, vec3(2.4)), texel.rgb / 12.92, lessThan(texel.rgb, vec3(0.04045))), texel.a);
}

vec3 SeedThreeAlbedo(vec3 color) {
	return mix(1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, color * 12.92, lessThan(color, vec3(0.0031308)));
}
#else
vec4 SeedThreeTexel(vec4 texel) {
	return texel;
}

vec3 SeedThreeAlbedo(vec3 color) {
	return color;
}
#endif

// A place in a view's picture (0 to 1 from its lower left) as texture coordinates: half a texel of the level read inside the
// view's edge, or the neighbour bleeds in.
vec2 SeedThreeUV(SeedThreeImpostor p, vec2 cell, vec2 at, float lod) {
	float inset = 0.5 * exp2(lod) / p.frame_size;
	vec2 uv = (cell + clamp(at, inset, 1.0 - inset)) / p.grid;
	return vec2(uv.x, 1.0 - uv.y);
}

// Where a ray meets the picture of a view. The ray goes through a place `on` it, along `ray`. xy: the place in the picture, zw:
// how far that place moves for each picture's width (two radii) that the surface stands above the picture's plane.
vec4 SeedThreeOnView(mat3 view, vec3 on, vec3 ray) {
	vec3 from = on * view, along = normalize(ray) * view;
	vec2 slope = along.xy / min(along.z, -0.05);
	return vec4((from.xy - slope * from.z) * 0.5 + 0.5, slope);
}

struct SeedThreeLook // what one view shows
{
	vec2 cell, at; // the view, and the place in its picture
	vec4 color;    // the texel of the albedo atlas: linear colour, coverage
	vec4 relief;   // the texel of the normal and depth atlas
};

// The height read where the ray meets the picture's plane moves the place along the ray onto the surface (parallax). Among many
// leaves this one step finds one. A limb a few texels wide that stands off the plane it would walk past: there the ray is
// followed through the heights, nearest first, to the first surface that it meets from the front, or from the side as long as
// it is no deeper behind the front than a limb is thick.
SeedThreeLook SeedThreeLookInto(SeedThreeImpostor p, sampler2D albedo, sampler2D normal_depth, vec2 cell, vec4 eye, vec3 quad, float lod) {
	vec4 on = SeedThreeOnView(SeedThreeView(cell, p.grid), quad, quad * eye.w - eye.xyz);
	float height = textureLod(normal_depth, SeedThreeUV(p, cell, on.xy, lod), lod).b - 0.5;
	if (p.limbs > 0.0) {
		const float half_step = 0.5 / 12.0, limb = 0.03;
		for (int i = 0; i < 12; i++) {
			float h = 0.5 - half_step * float(2 * i + 1);
			vec2 uv = SeedThreeUV(p, cell, on.xy + on.zw * h, lod);
			float front = textureLod(normal_depth, uv, lod).b - 0.5;
			if (h < front + half_step && h > front - limb && textureLod(albedo, uv, lod).a > 0.25) {
				height = clamp(front, h - half_step, h + half_step);
				break;
			}
		}
	}
	SeedThreeLook look;
	look.cell = cell;
	look.at = on.xy + on.zw * height;
	vec2 found = SeedThreeUV(p, cell, look.at, lod);
	look.color = SeedThreeTexel(textureLod(albedo, found, lod));
	look.relief = textureLod(normal_depth, found, lod);
	return look;
}

// ---- what a pixel sees ----

// A random number, 0 to 1, of a pixel or a texel.
float SeedThreeRandom(vec2 place) {
	uint s = (uint(int(place.x)) + uint(int(place.y)) * 8192u) * 747796405u + 2891336453u;
	uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
	return float((w >> 22u) ^ w) / 4294967296.0;
}

// Which of the three views a pixel shows (0, 1, 2), for a random number of its own: each with a chance in proportion to the cube
// of its weight, so that the nearest has most of the pixels (three slightly different pictures always mixed are a grain, on
// trunks above all). Their shares lie side by side in the atlas's order, which is a, b, c or, in the far triangle of a cell,
// c, b, a. So no pixel changes its pick where one view leaves and another enters: both have no share there.
int SeedThreePick(SeedThreeViews v, float random) {
	bool beyond = v.a.y > v.c.y;
	vec3 cube = v.weight * v.weight * v.weight;
	float at = random * (cube.x + cube.y + cube.z), first = beyond ? cube.z : cube.x;
	return at < first ? (beyond ? 2 : 0) : at < first + cube.y ? 1 : (beyond ? 0 : 2);
}

// Snow lies where nothing stands above: a hand's breadth higher this picture shows sky, or some part far behind.
float SeedThreeSnow(SeedThreeImpostor p, sampler2D albedo, sampler2D normal_depth, SeedThreeLook look, float up, float lod) {
	float leaf = smoothstep(0.004, 0.03, look.relief.a), metres = mix(0.05, mix(0.1, 0.24, leaf), p.snow);
	vec2 over = SeedThreeUV(p, look.cell, look.at + vec2(0.0, SeedThreeView(look.cell, p.grid)[1].y * metres / (2.0 * p.radius)), lod);
	float behind = (look.relief.b - textureLod(normal_depth, over, lod).b) * 2.0 * p.radius;
	float above = textureLod(albedo, over, lod).a * (1.0 - smoothstep(0.2, 0.5, behind));
	// (leaves catch it whichever way they turn, bare skin where it looks up)
	float lies = p.limbs > 1.0 ? smoothstep(0.15, 0.6, up) : smoothstep(-0.3, 0.4, up) * 0.6 + 0.4;
	float dust = smoothstep(0.6, 1.0, up) * p.snow * mix(0.4, 0.12, leaf);
	return min((1.0 - smoothstep(0.25, 0.6, above)) * lies + dust, 0.95) * min(p.snow * 8.0, 1.0);
}

struct SeedThreeSurface
{
	vec3 color;    // linear
	float opacity; // how much of the pixel it fills: draw it where this is over 0.5
	vec3 normal;
	float leaf;    // how much of the light behind it comes through, 0 to 1 of `transmission`; none through bark
	vec3 position; // from the sphere's centre, in radii
	float lod;     // the mip level it was read from
};

// quad, dx, dy: the place on the quad, and how it changes to the next pixel (dFdx, dFdy); at_switch: SeedThreeAtSwitch, or (1, 0) in
// a shadow map; random: a number of the pixel's own, 0 to 1.
SeedThreeSurface SeedThreeSurfaceAt(SeedThreeImpostor p, sampler2D albedo, sampler2D normal_depth, vec4 eye, vec3 quad, vec3 dx, vec3 dy, vec2 at_switch, float random) {
	SeedThreeViews v = SeedThreeViewsToward(normalize(eye.xyz), p.grid);
	float texels = max(max(length(dx), length(dy)) * 0.5 * p.frame_size, 1e-4); // of a picture across one pixel
	float lod = clamp(log2(texels) - at_switch.y, 0.0, p.max_mip);
	float crisp = max(1.0 / texels, 1.0); // magnified, coverage is sharpened to keep the edges crisp
	SeedThreeSurface s;
	SeedThreeLook look;
	if (p.limbs > 0.0) {
		// Once the rays have been followed, clear limbs stand in the same place in all three pictures: a pixel is the plant's as
		// far as they agree. The nearest picture has by far the most votes, so its leaves show, and the next takes over smoothly.
		SeedThreeLook a = SeedThreeLookInto(p, albedo, normal_depth, v.a, eye, quad, lod);
		SeedThreeLook b = SeedThreeLookInto(p, albedo, normal_depth, v.b, eye, quad, lod);
		SeedThreeLook c = SeedThreeLookInto(p, albedo, normal_depth, v.c, eye, quad, lod);
		vec3 votes = v.weight * v.weight * v.weight;
		votes *= votes;
		vec3 part = clamp((vec3(a.color.a, b.color.a, c.color.a) - 0.38) * crisp + 0.38, 0.0, 1.0) * votes / (votes.x + votes.y + votes.z);
		float cover = part.x + part.y + part.z;
		look = a;
		if (part.y > max(part.x, part.z)) {
			look = b;
		} else if (part.z > part.x) {
			look = c;
		}
		s.color = (a.color.rgb * part.x + b.color.rgb * part.y + c.color.rgb * part.z) / max(cover, 1e-4);
		s.normal = normalize(SeedThreeDecode(a.relief.rg * 2.0 - 1.0) * part.x + SeedThreeDecode(b.relief.rg * 2.0 - 1.0) * part.y
				+ SeedThreeDecode(c.relief.rg * 2.0 - 1.0) * part.z + vec3(0.0, 1e-5, 0.0));
		s.opacity = clamp((cover * at_switch.x - 0.12) * 1.3, 0.0, 1.0);
	} else {
		// Leaves stand anywhere: each pixel shows one of the pictures. Each texel of it is drawn where its coverage beats a
		// threshold of its own, so that a far crown stays a speckle of the right density, which belongs to the plant and moves with it.
		int pick = SeedThreePick(v, random);
		look = SeedThreeLookInto(p, albedo, normal_depth, pick == 0 ? v.a : pick == 1 ? v.b : v.c, eye, quad, lod);
		vec2 texel = floor((look.cell + clamp(look.at, 0.0, 1.0)) * p.frame_size);
		float cover = clamp((look.color.a - 0.38) * crisp + 0.38, 0.0, 1.0) * at_switch.x;
		s.color = look.color.rgb;
		s.normal = SeedThreeDecode(look.relief.rg * 2.0 - 1.0);
		// Bark is drawn by its coverage itself: a trunk one or two texels wide would come apart into dots.
		s.opacity = mix(clamp((cover - 0.12) * 1.3, 0.0, 1.0), clamp((cover - SeedThreeRandom(texel) * 0.875 - 0.0625) * 8.0 + 0.5, 0.0, 1.0),
				smoothstep(0.004, 0.03, look.relief.a));
	}
	s.leaf = look.relief.a;
	s.lod = lod;
	s.position = SeedThreeView(look.cell, p.grid) * (vec3(look.at, look.relief.b) * 2.0 - 1.0);
	if (p.snow > 0.0) {
		s.color = mix(s.color, vec3(0.80, 0.83, 0.87), SeedThreeSnow(p, albedo, normal_depth, look, s.normal.y, lod));
	}
	return s;
}

// ---- its light ----

// A texel of a deeper level averages the normals of many leaves: what the filter took from them the roughness gives back.
// roughness: `roughness` and `farRoughness`.
float SeedThreeRoughness(vec2 roughness, float lod) {
	return sqrt(mix(roughness.x * roughness.x, roughness.y * roughness.y, clamp(lod / 3.0, 0.0, 1.0)));
}

// What the skin of a leaf throws back like a mirror, a factor on the sun and the cosine at which it falls in: GGX, with the
// Fresnel rise toward grazing light that lets a crown before the sun shine.
float SeedThreeSheen(vec3 to_camera, vec3 to_sun, vec3 normal, float roughness) {
	vec3 between = normalize(to_camera + to_sun);
	float nl = clamp(dot(normal, to_sun), 0.0, 1.0), nv = clamp(dot(normal, to_camera), 0.0, 1.0);
	float nh = clamp(dot(normal, between), 0.0, 1.0), vh = clamp(dot(to_camera, between), 0.0, 1.0);
	float a2 = roughness * roughness * roughness * roughness, spread = nh * nh * (a2 - 1.0) + 1.0;
	float seen = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 1e-4);
	return (0.04 + 0.96 * pow(1.0 - vh, 5.0)) * seen * a2 / (3.14159265 * spread * spread);
}

// The same from leaves of every lean seen as one, a factor on the sun alone: wherever one stands some of them throw it at the
// viewer, evenly over the lit side of the crown (by the crown's one round normal it gathers in a white patch at its rim).
float SeedThreeMany(vec3 to_camera, vec3 to_sun, vec3 normal) {
	float between = sqrt((clamp(dot(to_camera, to_sun), -1.0, 1.0) + 1.0) * 0.5);
	return (0.04 + 0.96 * pow(1.0 - between, 5.0)) / (4.0 * 3.14159265) * clamp(dot(normal, to_sun) * 2.0 + 0.5, 0.0, 1.0);
}

// The light that comes through a leaf, a factor on `transmission` x leaf x the sun: most with the sun behind it, a little on
// every side. translucency: ambient, distortion, power, scale.
float SeedThreeShine(vec3 to_camera, vec3 to_sun, vec3 normal, vec4 translucency) {
	float straight = clamp(-dot(to_camera, normalize(to_sun + normal * translucency.y)), 0.0, 1.0);
	return pow(max(straight, 1e-4), translucency.z) * translucency.w + translucency.x;
}

// Where no shadow map reaches, the crown's own ball stands in for the shadow it throws on itself: the share of the sun that
// arrives at a place in it. 0.8 on the side in the sun, and on the far side what comes through, less the denser the crown.
// (A plant's shadow floor holds for this as for a shadow it receives.)
float SeedThreeOwnShade(vec3 position, vec3 to_sun, float opacity) {
	float dense = clamp((opacity - 0.3) / 0.42, 0.0, 1.0);
	return mix(0.25 - 0.17 * dense, 0.8, smoothstep(-0.6 + 0.25 * dense, 0.6, dot(position, to_sun)));
}
