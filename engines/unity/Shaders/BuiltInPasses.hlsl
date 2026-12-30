// SeedThree's shaders in the built-in render pipeline: its light, and a fragment function for each pass. What is drawn comes
// from Plant.hlsl, which is written with the names of the Universal pipeline's library: the first part here gives them.

#ifndef SEEDTHREE_BUILTIN_INCLUDED
#define SEEDTHREE_BUILTIN_INCLUDED

#include "HLSLSupport.cginc"
#undef UNITY_HALF_PRECISION_FRAGMENT_SHADER_REGISTERS // (light and shadow are looked up at the pixel's own point, also on phones)
#include "UnityCG.cginc"
#include "UnityLightingCommon.cginc"
#include "UnityImageBasedLighting.cginc"
#if !defined(SEEDTHREE_SHADOW_PASS)
#include "AutoLight.cginc"
#endif

#define UNITY_MATRIX_I_M unity_WorldToObject
float3 TransformObjectToWorld(float3 position) { return mul(unity_ObjectToWorld, float4(position, 1.0)).xyz; }
float3 TransformObjectToWorldNormal(float3 normal) { return UnityObjectToWorldNormal(normal); }
float GetOddNegativeScale() { return unity_WorldTransformParams.w; }

// Who looks: a place, with w = 1, or for a parallel view the direction toward it, with w = 0. It is read from the matrices in
// use: while a shadow map is drawn they are the light's.
float4 Viewer()
{
    float4x4 view = UNITY_MATRIX_V;
    return UNITY_MATRIX_P._m33 > 0.5 ? float4(view[2].xyz, 0.0) : float4(-mul(view._m03_m13_m23, (float3x3)view), 1.0);
}

float3 SunDirection() { return _WorldSpaceLightPos0.xyz; }

// Whether what is drawn is a shadow map. The camera's depth texture comes from the same pass, without a bias: it has to show just
// what the camera sees, because shadows are looked up at its depths.
bool InShadowMap()
{
#if defined(SEEDTHREE_SHADOW_PASS)
    return any(unity_LightShadowBias);
#else
    return false;
#endif
}

float4 PlantClip(float3 positionWS)
{
    float4 clipPosition = mul(UNITY_MATRIX_VP, float4(positionWS, 1.0));
#if defined(SEEDTHREE_SHADOW_PASS)
    clipPosition = UnityApplyLinearShadowBias(clipPosition);
#endif
    return clipPosition;
}

// A point as it goes into a shadow map: moved inward by the light's normal bias (UnityCG.cginc UnityClipSpaceShadowCasterPos).
float3 PlantCaster(float3 positionWS, float3 normalWS)
{
#if defined(SEEDTHREE_SHADOW_PASS)
    float aligned = dot(normalWS, normalize(UnityWorldSpaceLightDir(positionWS)));
    positionWS -= normalWS * (unity_LightShadowBias.z * sqrt(saturate(1.0 - aligned * aligned)));
#endif
    return positionWS;
}

#include "Plant.hlsl"

#if !defined(SEEDTHREE_SHADOW_PASS)

// ---- light ----

struct ShadowLook { float4 pos; unityShadowCoord4 _ShadowCoord; }; // (the names AutoLight.cginc's macros take)

// The light of this pass: the sun with the sky's and the probes' in the first, one more lamp in each that is added to it.
float3 PlantLight(PlantPoint p, float4 clipPosition)
{
    float4 viewer = Viewer();
    float3 toCamera = normalize(viewer.xyz - p.position * viewer.w), toLight = normalize(UnityWorldSpaceLightDir(p.position));

    ShadowLook look = { clipPosition, unityShadowCoord4(0.0, 0.0, 0.0, 0.0) };
    TRANSFER_SHADOW_WPOS(look, p.shadowPosition);
    UNITY_LIGHT_ATTENUATION(arriving, look, p.shadowPosition);
#if defined(DIRECTIONAL) || defined(DIRECTIONAL_COOKIE)
    #if defined(SHADOWS_SCREEN)
    float depth = dot(_WorldSpaceCameraPos - p.position, UNITY_MATRIX_V[2].xyz);
    float beyond = UnityComputeShadowFade(UnityComputeShadowFadeDistance(p.position, depth)); // 0 within the shadow distance, 1 past it
    #else
    float beyond = 1.0;
    #endif
    arriving = lerp(_Crown.y, 1.0, arriving * lerp(1.0, p.ownShade, beyond));
#endif

    // (Unity's lights hold the 1 / pi of diffuse light already; the other two are without it, and take a pi to make up for that)
    float3 front = p.color + SeedThreeSheen(toCamera, toLight, p.normal, p.roughness) * (p.sheen * UNITY_PI * (1.0 - _Glow.w * p.leaf));
    float3 behind = p.through * SeedThreeShine(toCamera, toLight, p.normal, _Translucency) * UNITY_PI;
    behind += SeedThreeMany(toCamera, toLight, p.normal) * (UNITY_PI * _Glow.w * p.leaf); // (what a crown's leaves mirror knows no one normal either)
    float3 color = _LightColor0.rgb * arriving * (front * saturate(dot(p.normal, toLight)) + behind);

#if !defined(SEEDTHREE_ADDED_LIGHT)
    color += _LightColor0.rgb * (_Glow.rgb + 0.43 * _Glow.w * p.color) * p.color * (p.leaf * (1.0 - _WorldSpaceLightPos0.w)); // (the crown's own glow knows no shadow)
    Unity_GlossyEnvironmentData mirror;
    mirror.roughness = p.roughness;
    mirror.reflUVW = reflect(-toCamera, p.normal);
    float rim = pow(1.0 - saturate(dot(p.normal, toCamera)), 4.0), rough = p.roughness * p.roughness;
    float shiny = lerp(0.04, saturate(1.04 - p.roughness), rim) / (rough * rough + 1.0);
    color += p.color * ShadeSH9(half4(p.normal, 1.0));
    color += Unity_GlossyEnvironment(UNITY_PASS_TEXCUBE(unity_SpecCube0), unity_SpecCube0_HDR, mirror) * shiny;
#endif

#if defined(FOG_LINEAR) || defined(FOG_EXP) || defined(FOG_EXP2)
    UNITY_CALC_FOG_FACTOR(clipPosition.z);
    #if defined(SEEDTHREE_ADDED_LIGHT)
    color *= saturate(unityFogFactor);
    #else
    color = lerp(unity_FogColor.rgb, color, saturate(unityFogFactor));
    #endif
#endif
    return color;
}

#endif

// ---- the passes ----

// What every pass begins with: the point that this pixel shows, unless there is none.
PlantPoint Seen(Varyings i, bool front)
{
    UNITY_SETUP_INSTANCE_ID(i);
    UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
    PlantPoint p = PlantPointAt(i, front);
    clip(p.opacity - 0.5);
    UNITY_APPLY_DITHER_CROSSFADE(i.positionCS.xy);
    return p;
}

#if defined(SEEDTHREE_SHADOW_PASS)

void ShadowFragment(Varyings i, bool front : SV_IsFrontFace, out float4 color : SV_Target SEEDTHREE_DEPTH)
{
    PlantPoint p = Seen(i, front);
#if defined(SHADOWS_CUBE) && !defined(SHADOWS_CUBE_IN_DEPTH_TEX)
    color = UnityEncodeCubeShadowDepth((length(p.position - _LightPositionRange.xyz) + unity_LightShadowBias.x) * _LightPositionRange.w);
#else
    color = 0.0;
#endif
    SEEDTHREE_WRITE_DEPTH(PlantClip(PlantCaster(p.position, p.normal)));
}

#else

void ForwardFragment(Varyings i, bool front : SV_IsFrontFace, out float4 color : SV_Target SEEDTHREE_DEPTH)
{
    PlantPoint p = Seen(i, front);
    float4 clipPosition = PlantClip(p.position);
    color = float4(PlantLight(p, clipPosition), 1.0);
    SEEDTHREE_WRITE_DEPTH(clipPosition);
}

#endif

#endif
