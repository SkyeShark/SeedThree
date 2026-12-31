// The leaves of the nearer levels, and the cards that picture whole twigs.

#ifndef SEEDTHREE_LEAVES_SURFACE_INCLUDED
#define SEEDTHREE_LEAVES_SURFACE_INCLUDED

CBUFFER_START(UnityPerMaterial)
float4 _Sphere, _Crown, _Color, _Picture, _Cuts0, _Cuts1, _Cuts2, _Haze;
float4 _Roughness, _Transmission, _Translucency, _Glow, _Tone01, _Tone23, _Tone45;
CBUFFER_END
Texture2D _BaseMap, _NormalMap, _ThroughMap;
SamplerState sampler_BaseMap;

struct Attributes
{
    float4 positionOS : POSITION;
    float3 normalOS : NORMAL;
    float4 tangentOS : TANGENT;
    float4 color : COLOR;
    float2 uv : TEXCOORD0;
    uint vertexID : SV_VertexID;
    UNITY_VERTEX_INPUT_INSTANCE_ID
};

struct Varyings
{
    float4 positionCS : SV_POSITION;
    float2 uv : TEXCOORD0;
    float3 positionWS : TEXCOORD1;
    float3 normalWS : TEXCOORD2;
    float4 tangentWS : TEXCOORD3;
    float4 color : TEXCOORD4;
    float4 inCrown : TEXCOORD5; // the place in the crown, from its centre in radii; tone
    nointerpolation float card : TEXCOORD6; // a number of the card's own
    UNITY_VERTEX_INPUT_INSTANCE_ID
    UNITY_VERTEX_OUTPUT_STEREO
};

Varyings PlantVertex(Attributes v)
{
    Varyings o = (Varyings)0;
    UNITY_SETUP_INSTANCE_ID(v);
    UNITY_TRANSFER_INSTANCE_ID(v, o);
    UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);

    o.uv = v.uv;
    o.card = (float)(v.vertexID / 4u % 61u);
    o.color = v.color * _Color;
    o.positionWS = TransformObjectToWorld(v.positionOS.xyz);
    o.normalWS = TransformObjectToWorldNormal(v.normalOS);
    o.tangentWS = float4(mul((float3x3)UNITY_MATRIX_M, v.tangentOS.xyz), v.tangentOS.w * GetOddNegativeScale());
    o.positionCS = PlantClip(PlantCaster(o.positionWS, o.normalWS));
    o.inCrown.xyz = (Mirrored(v.positionOS.xyz) - _Sphere.xyz) / _Sphere.w;
    o.inCrown.w = SeedThreeTone(dot(normalize(EyeOf(_Sphere).xyz), InPlant(SunDirection())), _Tone01, _Tone23, _Tone45);
    return o;
}

// Far away a texel of a mipmap is a share of leaf and gap. Each level has an alpha cut of its own, which leaves as much leaf as
// there is up close: one for all would close dense cards up with distance, and empty sparse ones.
float CutAt(float level)
{
    float4 cuts[3] = { _Cuts0, _Cuts1, _Cuts2 };
    level = clamp(level, 0.0, 10.999);
    uint i = (uint)level, next = i + 1u;
    return lerp(cuts[i / 4u][i % 4u], cuts[next / 4u][next % 4u], level - i);
}

PlantPoint PlantPointAt(Varyings i, bool front)
{
    float4 base = _BaseMap.Sample(sampler_BaseMap, i.uv);
    float2 texel = i.uv * _Picture.xy; // (of the picture in the plant's file, however small Unity has made its own)
    float level = log2(max(max(length(ddx(texel)), length(ddy(texel))), 1e-6)), cut = CutAt(level);
    // (a crown of threads becomes a haze with distance: each pixel cuts at a share of its own)
    cut *= InShadowMap() ? _Picture.z : lerp(1.0, lerp(_Haze.y, _Haze.z, SeedThreeRandom(i.positionCS.xy)), saturate(level - _Haze.x));
    // Needles and spines are thinner than a pixel from a few steps away: from where their picture's texels run together they are
    // drawn by the share of a pixel they cover. Each card has a dither of its own, or the gaps of one would lie over the next one's.
    bool byShare = _Picture.w > 0.0;
    if (byShare)
    {
        float fine = smoothstep(0.6, 2.0, level); // (near by the plain alpha at its cut)
        base.a = saturate(base.a * lerp(1.0, _Picture.w, fine));
        cut = lerp(CutAt(0.0), SeedThreeRandom(i.positionCS.xy + i.card * float2(37.0, 101.0)) * 0.94 + 0.03, fine);
    }
    float3 relief = UnpackNormal(_NormalMap.Sample(sampler_BaseMap, i.uv)), normal = normalize(i.normalWS);
    float3 tangent = i.tangentWS.xyz / max(length(i.tangentWS.xyz), 1e-6);
    float3 bent = tangent * relief.x + cross(normal, tangent) * (relief.y * i.tangentWS.w) + normal * relief.z;
    float side = front ? 1.0 : -1.0;
    PlantPoint o;
    o.position = i.positionWS;
    // The normals of a card are the crown's, bent outward, and the same for both of its sides: turned round on its back, every
    // second leaf would face into the crown and go black. Leaves that are real blades have no cut, and light by their faces.
    o.normal = cut > 0.0 ? normalize(normal + (bent - normal) * (0.9 * side)) : normalize(bent) * side;
    o.color = base.rgb * i.color.rgb * i.inCrown.w;
    o.opacity = cut > 0.0 ? saturate((base.a - cut) / (byShare ? 0.125 : max(fwidth(base.a), 1e-4)) + 0.5) : 1.0;
    o.roughness = _Roughness.x;
    o.through = _Transmission.rgb * _ThroughMap.Sample(sampler_BaseMap, i.uv).rgb * i.inCrown.w * lerp(1.0, i.color.g, _Transmission.w);
    o.leaf = 1.0;
    o.sheen = 1.0;
    o.ownShade = SeedThreeOwnShade(i.inCrown.xyz, InPlant(SunDirection()), _Crown.x);
    o.shadowPosition = o.position;
    return o;
}

#endif
