// The impostor's quad: where one of its vertices goes, in the mesh's space. It faces whoever looks at the plant: the camera, a place, or
// while a shadow map is drawn the light, a direction. A view without perspective looks from one direction as well.
//
// This is the body of a Custom node in the vertex shader. make_plant.py gives it its pins, and puts seedthree_impostor.hlsl
// before it as `plant`; those functions work in the plant's own frame, in radii of its sphere from the sphere's centre.

bool direction = InShadowMap > 0.5 || View.ViewToClip._44 >= 1.0;
float3 from = direction ? Back : (Camera - Centre) / Size;
float4 eye = float4(dot(from, AxisX), dot(from, AxisY), dot(from, AxisZ), direction ? 0.0 : 1.0);
if (direction) eye.xyz = normalize(eye.xyz);
bool strip = Corner.x > 1.5; // (the four vertices for the trunk)
float3 place = plant.SeedThreeQuad(eye, Corner * 2.0 - float2(strip ? 5.0 : 1.0, 1.0));

if (Share == 0.0)
{
    place = 0.0; // (the level before it has the whole plant still: folded up, it costs nothing)
}
else if (InShadowMap > 0.5)
{
    // In a shadow map the depth is the mesh's own, no pixel depth offset reaches it. So the quad, which is a grid, takes on the shape of
    // the plant as the light sees it, from the heights in the three pictures nearest to it. In a crown half of the leaves stand before this
    // mean surface, in the light, and the others behind it, in the shade. Clear limbs are the surface: there it stands a limb deeper.
    float height = 0.0;
    if (strip)
    {
        // On that grid a trunk would lie in its own shade, for the grid stands as high as the leaves around it. So ImpostorSurface.hlsl leaves
        // it out there and draws it on this strip, which stands just behind the plant's axis. (The point of the axis that the light sees at
        // this place is place.y / (1 - eye.y * eye.y) above the middle.)
        height = place.y * eye.y / max(dot(eye.xz, eye.xz), 0.02) - 0.08;
    }
    else
    {
        SeedThreeImpostor p;
        p.center = 0.0; p.radius = Size / 100.0; p.grid = Views.x; p.frameSize = Views.y; p.maxMip = Views.z; p.limbs = Limbs; p.snow = 0.0; p.vDown = 1.0;
        SeedThreeViews v = plant.SeedThreeViewsToward(eye.xyz, p.grid);
        float2 cells[3] = { v.a, v.b, v.c };
        float weights[3] = { v.weight.x, v.weight.y, v.weight.z }, lod = p.maxMip - 4.0;
        for (int i = 0; i < 3; i++)
        {
            float3x3 view = plant.SeedThreeView(cells[i], p.grid);
            float4 on = plant.SeedThreeOnView(view, place, -eye.xyz);
            float2 at = on.xy + on.zw * (NormalDepth.SampleLevel(NormalDepthSampler, plant.SeedThreeUV(p, cells[i], on.xy, lod), lod).b - 0.5);
            float found = NormalDepth.SampleLevel(NormalDepthSampler, plant.SeedThreeUV(p, cells[i], at, lod), lod).b;
            height += weights[i] * dot(mul(float3(at, found) * 2.0 - 1.0, view), eye.xyz);
        }
        if (Limbs > 0.5) height -= 0.04;
    }
    place += eye.xyz * height;
}
else if (strip)
{
    place = 0.0; // (folded up)
}
else
{
    // The pixel depth offset only leads away from the camera: the quad stands before the whole crown, one radius nearer, each corner
    // on its own line of sight.
    float far = length(eye.xyz);
    place = direction ? place + eye.xyz : lerp(place, eye.xyz, min(1.0, 0.5 * far) / far);
}
Eye = eye.xyz;
return Centre + (AxisX * place.x + AxisY * place.y + AxisZ * place.z) * Size;
