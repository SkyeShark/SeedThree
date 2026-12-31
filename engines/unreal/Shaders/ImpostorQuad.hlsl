// The impostor's quad: where one of its vertices goes, in the mesh's space. It faces whoever looks at the plant: the camera or, while
// a shadow map is drawn, the light.
//
// This is the body of a Custom node in the vertex shader. make_plant.py gives it its pins, and puts seedthree_impostor.hlsl
// before it as `plant`; those functions work in the plant's own frame, in radii of its sphere from the sphere's centre.

float3 from = InShadowMap > 0.5 ? Viewer : (Viewer - Centre) / Size;
float4 eye = float4(dot(from, AxisX), dot(from, AxisY), dot(from, AxisZ), 1.0 - InShadowMap);
if (InShadowMap > 0.5) eye.xyz = normalize(eye.xyz);
float3 place = plant.SeedThreeQuad(eye, Corner * 2.0 - 1.0);

if (InShadowMap > 0.5)
{
    // In a shadow map the depth is the mesh's own, no pixel depth offset reaches it. So the quad, which is a grid, takes on the shape of
    // the plant as the light sees it, from the heights in the three pictures nearest to it. In a crown half of the leaves stand before this
    // mean surface, in the light, and the others behind it, in the shade. Clear limbs are the surface: there it stands a limb deeper. So is a
    // trunk, but the quad's vertices are too far apart for it, and most stand beside it, at the height of the leaves around: each looks about
    // itself, far enough that those on both sides of a trunk find it, and goes well behind it. (Wood lets no light through, that is the
    // picture's last number. Petals do not either, but they do not stand under the middle of the plant.)
    SeedThreeImpostor p;
    p.center = 0.0; p.radius = Size / 100.0; p.grid = Views.x; p.frameSize = Views.y; p.maxMip = Views.z; p.limbs = Limbs; p.snow = 0.0; p.vDown = 1.0;
    SeedThreeViews v = plant.SeedThreeViewsToward(eye.xyz, p.grid);
    float2 cells[3] = { v.a, v.b, v.c };
    float weights[3] = { v.weight.x, v.weight.y, v.weight.z }, lod = p.maxMip - 4.0, height = 0.0;
    float2 about[7] = { float2(0.0, 0.0), float2(0.022, 0.0), float2(-0.022, 0.0), float2(0.044, 0.0), float2(-0.044, 0.0),
        float2(0.0, 0.032), float2(0.0, -0.032) };
    for (int i = 0; i < 3; i++)
    {
        float3x3 view = plant.SeedThreeView(cells[i], p.grid);
        float4 on = plant.SeedThreeOnView(view, place, -eye.xyz);
        float2 at = on.xy + on.zw * (NormalDepth.SampleLevel(NormalDepthSampler, plant.SeedThreeUV(p, cells[i], on.xy, lod), lod).b - 0.5);
        float stands = 0.0;
        for (int k = 0; k < 7; k++)
        {
            float2 there = at + about[k];
            float2 found = NormalDepth.SampleLevel(NormalDepthSampler, plant.SeedThreeUV(p, cells[i], there, lod), lod).ba;
            float3 spot = mul(float3(there, found.x) * 2.0 - 1.0, view);
            float h = dot(spot, eye.xyz);
            if (k == 0) stands = Limbs > 0.5 ? h - 0.04 : h;
            if (Limbs < 0.5 && found.y < 0.03 && spot.y < -0.25 && length(spot.xz) < 0.35) stands = min(stands, h - 0.15);
        }
        height += weights[i] * stands;
    }
    place += eye.xyz * height;
}
else
{
    // The pixel depth offset only leads away from the camera: the quad stands before the whole crown, one radius nearer, each corner
    // on its own line of sight.
    float far = length(eye.xyz);
    place = lerp(place, eye.xyz, min(1.0, 0.5 * far) / far);
}
Eye = eye.xyz;
return Centre + (AxisX * place.x + AxisY * place.y + AxisZ * place.z) * Size;
