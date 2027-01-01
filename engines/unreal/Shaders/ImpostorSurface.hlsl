// What a pixel of the impostor shows. seedthree_impostor.hlsl finds it in the pictures; this brings it into Unreal's world.
//
// This is the body of a Custom node in the pixel shader. make_plant.py gives it its pins, and puts seedthree_impostor.hlsl
// before it as `plant`; those functions work in the plant's own frame, in radii of its sphere from the sphere's centre. PlantX,
// PlantY and PlantZ are the axes of that frame in the world, as long as the plant is scaled.

SeedThreeImpostor p;
p.center = 0.0; p.radius = Size / 100.0; p.grid = Views.x; p.frameSize = Views.y; p.maxMip = Views.z; p.limbs = Limbs; p.snow = Snow; p.vDown = 1.0;
bool parallel = View.ViewToClip._44 >= 1.0; // (a view without perspective)
float4 eye = float4(Eye, InShadowMap > 0.5 || parallel ? 0.0 : 1.0);
bool strip = Corner.x > 1.5; // (ImpostorQuad.hlsl)
float2 corner = Corner * 2.0 - float2(strip ? 5.0 : 1.0, 1.0);
float3 quad = plant.SeedThreeQuad(eye, corner), quadX = 0.0, quadY = 0.0;
#if PIXELSHADER // (a ray of ray tracing has no neighbours to compare itself with)
quadX = ddx(quad);
quadY = ddy(quad);
#endif

// Unreal picks a level by how large a plant looks: that size is worth this distance, in metres, from a plant of scale 1 through a lens of
// 50 degrees, for which the switch distance is meant (tan 25 degrees = 0.4663).
float3 toCamera = PlantX * eye.x + PlantY * eye.y + PlantZ * eye.z;
float away = length(eye.xyz) * p.radius * min(TanHalfView.x, TanHalfView.y) / 0.4663;
if (parallel) away = 1.0 / (length(PlantX) * max(View.ViewToClip._11, View.ViewToClip._22) * 46.63);
float2 atSwitch = InShadowMap > 0.5 ? float2(1.0, 0.0) : plant.SeedThreeAtSwitch(away, Switch.x, Switch.y);

// (where drawings are averaged, each pixel takes turns among the three nearest pictures, each picture as often as it weighs: HandOverPixel.hlsl.
// Five times its turn: with the same one, an impostor that has half of a pixel's drawings would show half of its pictures)
float random = frac(plant.SeedThreeRandom(Pixel) + (InShadowMap > 0.5 ? 0.0 : 5.0 * Turn));
SeedThreeSurface s = plant.SeedThreeSurfaceAt(p, Albedo, NormalDepth, AlbedoSampler, eye, quad, quadX, quadY, atSwitch, random);
float tone = plant.SeedThreeTone(dot(normalize(toCamera), ToSun), float4(ToneAt0.x, Tone0.x, ToneAt0.y, Tone0.y),
    float4(ToneAt0.z, Tone0.z, ToneAt1.x, Tone1.x), float4(ToneAt1.y, Tone1.y, ToneAt1.z, Tone1.z));

// (a crown that lets light pass leaves out a share of the shadow map's pixels: no shadow is darker than that)
Cover = InShadowMap > 0.5 && random < ShadowFloor ? 0.0 : s.opacity;
// (in a shadow map the strip draws what is trunk, wood near the axis below the middle, and the grid all else)
bool trunk = Limbs < 0.5 && s.leaf < 0.03 && s.position.y < -0.1 && length(s.position.xz) < 0.2 && abs(corner.x) < 0.125 && corner.y < 0.125;
if (InShadowMap > 0.5 && trunk != strip) Cover = 0.0;
if (Shown < 0.5) Cover = 0.0; // (HandOverPixel.hlsl)
Rough = plant.SeedThreeRoughness(Roughness.xy, s.lod);
// (Leaves: how much of the light through a leaf goes into the subsurface colour, how much into the base colour; their specular. Wood has 0.5.)
Shiny = saturate(lerp(0.5, Leaves.z, smoothstep(0.004, 0.03, s.leaf)) * tone);
Through = saturate(Transmission * (s.leaf * Leaves.x * tone));
// (a normal goes the way of the planes it stands on, also on a plant that is stretched or mirrored)
float3 acrossX = cross(PlantY, PlantZ), acrossY = cross(PlantZ, PlantX), acrossZ = cross(PlantX, PlantY);
Facing = normalize(acrossX * s.normal.x + acrossY * s.normal.y + acrossZ * s.normal.z) * (dot(PlantX, acrossX) < 0.0 ? -1.0 : 1.0);
// how much deeper than the quad the surface lies
float far = length(eye.xyz);
float3 deeper = s.position - (parallel ? quad + eye.xyz : lerp(quad, eye.xyz, min(1.0, 0.5 * far) / far));
Deeper = InShadowMap > 0.5 ? 0.0 : max(dot(PlantX * deeper.x + PlantY * deeper.y + PlantZ * deeper.z, Ahead) * Size, 0.0);
return saturate((s.color + Transmission * (s.leaf * Leaves.y)) * tone);
