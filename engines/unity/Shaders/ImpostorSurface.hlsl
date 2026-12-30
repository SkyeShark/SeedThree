// The impostor: one quad that faces the camera, or the light whose shadow map is drawn. seedthree_impostor.hlsl finds what each
// pixel sees; this file brings the camera into the plant's frame, and the surface back out of it.

#ifndef SEEDTHREE_IMPOSTOR_SURFACE_INCLUDED
#define SEEDTHREE_IMPOSTOR_SURFACE_INCLUDED

#define SEEDTHREE_OWN_DEPTH // the depth written is the surface's, not the quad's

CBUFFER_START(UnityPerMaterial)
float4 _Sphere, _Views, _Switch, _Crown, _Roughness, _Transmission, _Translucency, _Glow, _Tone01, _Tone23, _Tone45;
CBUFFER_END
Texture2D _Albedo, _NormalDepth;
SamplerState seedthree_trilinear_clamp_sampler; // (Unity makes the sampler that its name says)
float _SeedThreeSnow; // for all plants of the scene, 0 to 1

struct Attributes
{
    float4 positionOS : POSITION;
    float2 corner : TEXCOORD0;
    UNITY_VERTEX_INPUT_INSTANCE_ID
};

struct Varyings
{
    float4 positionCS : SV_POSITION;
    float3 quad : TEXCOORD0;
    nointerpolation float4 eye : TEXCOORD1;
    nointerpolation float3 whole : TEXCOORD2; // the same for the whole plant: coverage gain, mip levels finer, tone
    UNITY_VERTEX_INPUT_INSTANCE_ID
    UNITY_VERTEX_OUTPUT_STEREO
};

SeedThreeImpostor Numbers()
{
    SeedThreeImpostor p;
    p.center = _Sphere.xyz;
    p.radius = _Sphere.w;
    p.grid = _Views.x;
    p.frameSize = _Views.y;
    p.maxMip = _Views.z;
    p.limbs = _Views.w;
    p.snow = _SeedThreeSnow;
    p.vDown = 0.0;
    return p;
}

Varyings PlantVertex(Attributes v)
{
    Varyings o = (Varyings)0;
    UNITY_SETUP_INSTANCE_ID(v);
    UNITY_TRANSFER_INSTANCE_ID(v, o);
    UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);

    o.eye = EyeOf(_Sphere);
    o.quad = SeedThreeQuad(o.eye, v.corner * 2.0 - 1.0);
    o.positionCS = PlantClip(TransformObjectToWorld(Mirrored(_Sphere.xyz + o.quad * _Sphere.w)));
    o.whole = float3(1.0, 0.0, SeedThreeTone(dot(normalize(o.eye.xyz), InPlant(SunDirection())), _Tone01, _Tone23, _Tone45));
    if (o.eye.w > 0.0 && !InShadowMap())
    {
        // A LOD Group goes by how large a plant looks. That size is worth this distance through a lens of 50 degrees, for which
        // the plant's switch distance is meant (1 / tan 25 degrees = 2.1445).
        float away = length(o.eye.xyz) * _Sphere.w * 2.1445 / abs(UNITY_MATRIX_P._m11);
        o.whole.xy = SeedThreeAtSwitch(away, _Switch.x, _Switch.y);
    }
    return o;
}

PlantPoint PlantPointAt(Varyings i, bool front)
{
    SeedThreeImpostor p = Numbers();
    SeedThreeSurface s = SeedThreeSurfaceAt(p, _Albedo, _NormalDepth, seedthree_trilinear_clamp_sampler,
        i.eye, i.quad, ddx(i.quad), ddy(i.quad), i.whole.xy, SeedThreeRandom(i.positionCS.xy));
    PlantPoint o;
    o.position = TransformObjectToWorld(Mirrored(p.center + s.position * p.radius));
    o.normal = TransformObjectToWorldNormal(Mirrored(s.normal));
    o.color = s.color * i.whole.z;
    o.opacity = s.opacity;
    o.roughness = SeedThreeRoughness(_Roughness.xy, s.lod);
    o.through = _Transmission.rgb * (s.leaf * i.whole.z);
    o.leaf = smoothstep(0.004, 0.03, s.leaf);
    o.sheen = i.whole.z;
    o.ownShade = SeedThreeOwnShade(s.position, InPlant(SunDirection()), _Crown.x);
    // one step of the 8-bit heights nearer the sun, times the texels a pixel averages
    float radius = length(mul((float3x3)UNITY_MATRIX_M, float3(0.0, p.radius, 0.0)));
    o.shadowPosition = o.position + SunDirection() * (radius * exp2(s.lod) / 127.5);
    return o;
}

#endif
