// Whether a pixel is its level's, 1, or belongs to the level that it hands over to or takes over from, 0. An even pattern decides, and both
// levels go by the same one: together they have every pixel once.
//
// This is the body of a Custom node in the pixel shader. make_plant.py gives it its pins, and puts seedthree_impostor.hlsl before it as
// `plant`. Turn, its second output, is for the other dithers too, those of PlantSurface.hlsl and ImpostorSurface.hlsl: where several
// drawings are averaged into one picture, each takes another turn.

// Temporal antialiasing counts its pictures, and that is Frame. Movie Render Queue without it draws every picture several times, each a part
// of a pixel aside, and leaves Frame at 0: there it is the number of the drawing.
uint turn = (uint)Frame;
bool averaged = true;
float clumps = 0.5;
#if PIXELSHADER
if (View.TemporalAAParams.y < 1.5 && InShadowMap < 0.5)
{
    averaged = any(View.TemporalAAJitter.xy != 0.0);
    if (averaged) turn = View.StateFrameIndex & 15u;
}
// Where nothing is averaged (FXAA, MSAA, none) a pattern on the screen would stand in the plant as dots. There it is one on the plant, a
// smooth noise: clump after clump goes over to the next level, ten of them to a radius. It is reckoned for the place where a pixel's line of
// sight passes the middle of the plant, which is the same for both levels, and does not change while the camera only turns. (Without
// perspective all lines of sight are one direction: there the plant goes over at once, half way.)
if (!averaged && View.ViewToClip._44 < 1.0)
{
    float3 place = (Aside - ToCamera * dot(Aside, ToCamera)) * 10.0 + 64.0, cell = floor(place), into = smoothstep(0.0, 1.0, place - cell);
    clumps = 0.0;
    for (uint i = 0u; i < 8u; i++)
    {
        float3 corner = float3(i & 1u, (i >> 1u) & 1u, i >> 2u), weight = lerp(1.0 - into, into, corner);
        clumps += plant.SeedThreeRandom(cell.xy + corner.xy + (cell.z + corner.z) * float2(37.0, 101.0)) * weight.x * weight.y * weight.z;
    }
    clumps = clamp(0.5 + 1.5 * (clumps - 0.5), 0.0, 0.9999);
}
#endif
// (read with its bits the other way round, a number that counts up jumps about between 0 and 1, and 8 or 16 in a row lie there evenly)
Turn = float(reversebits(turn)) / 4294967296.0;
float pattern = averaged ? frac(52.9829189 * frac(dot(Pixel, float2(0.06711056, 0.00583715))) + (InShadowMap > 0.5 ? 0.0 : Turn)) : clumps;
return (Share < 0.0 ? pattern >= 1.0 + Share : pattern < Share) ? 1.0 : 0.0;
