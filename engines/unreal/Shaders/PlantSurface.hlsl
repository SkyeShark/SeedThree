// The nearer levels: bark, leaves, and the cards that picture whole twigs.
//
// This is the body of a Custom node in the pixel shader. make_plant.py gives it its pins, and puts seedthree_impostor.hlsl
// before it as `plant`.

// From this pixel to the next: how many texels of the picture, how much alpha; and across which way the leaf itself lies.
float texels = 1.0, edge = 1e-4;
float3 lean = Parameters.TangentToWorld[2];
#if PIXELSHADER // (a ray of ray tracing has no neighbours to compare itself with)
texels = max(length(ddx(UV) * Picture.xy), length(ddy(UV) * Picture.xy));
lean = cross(ddx(Place), ddy(Place));
#endif
// (needles and spines: 0 where they are wider than a pixel, 1 where their picture's texels run together)
float fine = ByShare > 0.0 ? smoothstep(1.5, 4.0, texels) : 0.0;
float alpha = ByShare > 0.0 ? saturate(Alpha * lerp(1.0, ByShare, fine)) : Alpha * lerp(1.0, VertexAlpha, UseVertexColor);
#if PIXELSHADER
edge = max(fwidth(alpha), edge);
#endif

// Far away a texel of a mipmap is a share of leaf and gap. Each level has an alpha cut of its own, which leaves as much leaf as
// there is up close: one for all would close dense cards up with distance, and empty sparse ones.
float cuts[12] = { Cuts0.x, Cuts0.y, Cuts0.z, Cuts1.x, Cuts1.y, Cuts1.z, Cuts2.x, Cuts2.y, Cuts2.z, Cuts3.x, Cuts3.y, Cuts3.z };
float level = log2(max(texels, 1e-6)), within = clamp(level, 0.0, 10.999);
uint below = (uint)within;
float cut = lerp(cuts[below], cuts[below + 1u], within - below);
// (a crown of threads becomes a haze with distance: from the level Haze.x on each pixel cuts at a share of its own, Haze.y to Haze.z)
// (five times the turn of HandOverPixel.hlsl: with the same one, a level that has half of a pixel's drawings would have half of its shares)
float turn = InShadowMap > 0.5 ? 0.0 : 5.0 * Turn;
float random = frac(plant.SeedThreeRandom(Pixel) + turn);
cut *= InShadowMap > 0.5 ? ShadowCut : lerp(1.0, lerp(Haze.y, Haze.z, random), saturate(level - Haze.x));
// Needles and spines are thinner than a pixel from a few steps away: a cut makes solid lobes of them, or drops them. From where their
// picture's texels run together they are drawn by the share of a pixel they cover, by a dither. Each card has one of its own (its
// number is in VertexAlpha), or the gaps of one would lie over the next one's.
if (ByShare > 0.0)
    cut = lerp(cuts[0], frac(plant.SeedThreeRandom(Pixel + round(VertexAlpha * 60.0) * float2(37.0, 101.0)) + turn) * 0.94 + 0.03, fine);
Cover = cut > 0.0 ? saturate((alpha - cut) / edge + 0.5) : 1.0;
// (a crown that lets light pass leaves out a share of the shadow map's pixels, the same for each leaf: no shadow is darker than that)
if (InShadowMap > 0.5 && random < ShadowFloor) Cover = 0.0;
if (Shown < 0.5) Cover = 0.0; // (HandOverPixel.hlsl)

// Cards that picture whole twigs shade each other less than the leaves they stand for.
float tone = plant.SeedThreeTone(dot(ToCamera, ToSun), float4(ToneAt0.x, Tone0.x, ToneAt0.y, Tone0.y),
    float4(ToneAt0.z, Tone0.z, ToneAt1.x, Tone1.x), float4(ToneAt1.y, Tone1.y, ToneAt1.z, Tone1.z));

// Close by each leaf takes the light by its own lean: its colour where it faces the sun, what comes through where it turns its back to
// it, and a glint of its own. Between 8 and 40 metres away it becomes one of many, which the leaves on a card that pictures a twig are
// at any distance: those are lit as one, by the crown's normal, and mirror little, because no leaf of theirs lies that way.
float many = Many * (Single > 0.5 ? smoothstep(8.0, 40.0, length(Place) / 100.0) : 1.0);
// (how much of the light through a leaf goes into the subsurface colour, how much into the base colour; specular)
float3 share = lerp(OneLeaf, ManyLeaves, many);
float3 light = Transmission * Shine * lerp(1.0, VertexColor.g, UseVertexColor);
Through = saturate(light * (share.x * tone));
Shiny = saturate(share.z * tone);
Rough = RoughnessMap * Roughness;
// (no leaf is flat: its own bending spreads its glint, and the lean of all its neighbours that of many)
if (Many > 0.5) Rough = lerp(sqrt(sqrt(saturate(Rough * Rough * Rough * Rough + 0.16))), sqrt(saturate(Rough * Rough + 0.45)), many);

// The normals of a card are the crown's, bent outward, and the same for both of its sides. Unreal turns a normal round on the back
// of a face: turned round once more here, or every second leaf would face into the crown and go black. Leaves that are real blades,
// and bark, have no such cards (Card 0) and turn.
float3 outward = float3(0.0, 0.0, 1.0), facing = outward;
if (Single > 0.5)
{
    lean = mul(Parameters.TangentToWorld, dot(lean, ToCamera) < 0.0 ? -lean : lean); // (the side that is seen, in tangent space)
    facing = lerp(lean / max(length(lean), 1e-9), outward, many);
}
Facing = Card > 0.5 ? normalize(facing + (Relief - outward) * (0.9 * Side)) * Side : Relief;
return saturate((BaseColor * Color * lerp(1.0, VertexColor, UseVertexColor) + light * share.y) * tone);
