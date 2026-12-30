// SeedThree's shaders in the Universal Render Pipeline: its light, and a fragment function for each pass. What is drawn comes
// from Plant.hlsl.

#ifndef SEEDTHREE_UNIVERSAL_INCLUDED
#define SEEDTHREE_UNIVERSAL_INCLUDED

#define _ALPHATEST_ON 1 // (URP has IsAlphaToMaskAvailable only for shaders with a cut)
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
#if defined(LOD_FADE_CROSSFADE)
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/LODCrossFade.hlsl"
#endif

float3 _LightDirection, _LightPosition; // of the light whose shadow map is drawn

// Who looks: a place, with w = 1, or for a parallel view the direction toward it, with w = 0.
float4 Viewer()
{
#if defined(SEEDTHREE_SHADOW_PASS) && defined(_CASTING_PUNCTUAL_LIGHT_SHADOW)
    return float4(_LightPosition, 1.0);
#elif defined(SEEDTHREE_SHADOW_PASS)
    return float4(_LightDirection, 0.0);
#else
    return IsPerspectiveProjection() ? float4(GetCameraPositionWS(), 1.0) : float4(-GetViewForwardDir(), 0.0);
#endif
}

float3 SunDirection() { return _MainLightPosition.xyz; }

// Whether what is drawn is a shadow map.
bool InShadowMap()
{
#if defined(SEEDTHREE_SHADOW_PASS)
    return true;
#else
    return false;
#endif
}

float4 PlantClip(float3 positionWS)
{
    float4 clipPosition = TransformWorldToHClip(positionWS);
#if defined(SEEDTHREE_SHADOW_PASS) && !defined(_CASTING_PUNCTUAL_LIGHT_SHADOW)
    // what stands before the near plane of the sun's shadow map casts its shadow from there
    #if UNITY_REVERSED_Z
    clipPosition.z = min(clipPosition.z, UNITY_NEAR_CLIP_VALUE);
    #else
    clipPosition.z = max(clipPosition.z, UNITY_NEAR_CLIP_VALUE);
    #endif
#endif
    return clipPosition;
}

// A point as it goes into a shadow map: moved by the light's bias.
float3 PlantCaster(float3 positionWS, float3 normalWS)
{
#if defined(SEEDTHREE_SHADOW_PASS)
    float4 light = Viewer();
    return ApplyShadowBias(positionWS, normalWS, light.w > 0.0 ? normalize(light.xyz - positionWS) : light.xyz);
#else
    return positionWS;
#endif
}

#include "Plant.hlsl"

// ---- light ----

float3 LitBy(Light light, PlantPoint p, float3 toCamera)
{
#if defined(_LIGHT_LAYERS)
    if (!IsMatchingLightLayer(light.layerMask, GetMeshRenderingLayer())) return 0.0;
#endif
    // (Unity's lights hold the 1 / pi of diffuse light already; the other two are without it, and take a pi to make up for that)
    float3 front = p.color + SeedThreeSheen(toCamera, light.direction, p.normal, p.roughness) * (p.sheen * PI * (1.0 - _Glow.w * p.leaf));
    float3 behind = p.through * SeedThreeShine(toCamera, light.direction, p.normal, _Translucency) * PI;
    behind += SeedThreeMany(toCamera, light.direction, p.normal) * (PI * _Glow.w * p.leaf); // (what a crown's leaves mirror knows no one normal either)
    return light.color * (light.distanceAttenuation * light.shadowAttenuation) * (front * saturate(dot(p.normal, light.direction)) + behind);
}

float3 PlantLight(PlantPoint p, float4 positionCS)
{
    InputData inputData = (InputData)0; // (URP's loop over the lights reads these two from it, by this name)
    inputData.positionWS = p.position;
    inputData.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(positionCS);
    float3 toCamera = GetWorldSpaceNormalizeViewDir(p.position);
    BRDFData brdf;
    half alpha = 1.0;
    InitializeBRDFData(p.color, 0.0, 0.0, 1.0 - p.roughness, alpha, brdf);
    AmbientOcclusionFactor hidden = CreateAmbientOcclusionFactor(inputData.normalizedScreenSpaceUV, 1.0);
    float3 ambient = GlobalIllumination(brdf, (BRDFData)0, 0.0, SampleSH(p.normal), hidden.indirectAmbientOcclusion,
        p.position, p.normal, toCamera, inputData.normalizedScreenSpaceUV);

    Light sun = GetMainLight(TransformWorldToShadowCoord(p.shadowPosition), p.position, unity_ProbesOcclusion);
#if defined(_MAIN_LIGHT_SHADOWS) || defined(_MAIN_LIGHT_SHADOWS_CASCADE) || defined(_MAIN_LIGHT_SHADOWS_SCREEN)
    float beyond = GetMainLightShadowFade(p.position); // 0 within the shadow distance, 1 past it
#else
    float beyond = 1.0;
#endif
    sun.shadowAttenuation = lerp(_Crown.y, 1.0, sun.shadowAttenuation * lerp(1.0, p.ownShade, beyond));
    float3 direct = LitBy(sun, p, toCamera) + sun.color * (_Glow.rgb + 0.43 * _Glow.w * p.color) * p.color * p.leaf; // (the crown's own glow knows no shadow)

#if defined(_ADDITIONAL_LIGHTS) || defined(_ADDITIONAL_LIGHTS_VERTEX)
    #if USE_FORWARD_PLUS || USE_CLUSTER_LIGHT_LOOP
    for (uint n = 0; n < min(URP_FP_DIRECTIONAL_LIGHTS_COUNT, MAX_VISIBLE_LIGHTS); n++)
        direct += LitBy(GetAdditionalLight(n, p.position, unity_ProbesOcclusion), p, toCamera);
    #endif
    uint count = GetAdditionalLightsCount();
    LIGHT_LOOP_BEGIN(count)
        direct += LitBy(GetAdditionalLight(lightIndex, p.position, unity_ProbesOcclusion), p, toCamera);
    LIGHT_LOOP_END
#endif

    return MixFog(ambient + direct * hidden.directAmbientOcclusion, InitializeInputDataFog(float4(p.position, 1.0), 0.0));
}

// ---- the passes ----

// What every pass begins with: the point that this pixel shows, unless there is none.
PlantPoint Seen(Varyings i, bool front, float least)
{
    UNITY_SETUP_INSTANCE_ID(i);
    UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
    PlantPoint p = PlantPointAt(i, front);
    clip(p.opacity - least);
#if defined(LOD_FADE_CROSSFADE)
    LODFadeCrossFade(i.positionCS);
#endif
    return p;
}

void ForwardFragment(Varyings i, bool front : SV_IsFrontFace, out float4 color : SV_Target SEEDTHREE_DEPTH)
{
    bool samples = IsAlphaToMaskAvailable(); // with several samples a pixel, its opacity says how many of them are drawn
    PlantPoint p = Seen(i, front, samples ? 0.001 : 0.5);
    color = float4(PlantLight(p, i.positionCS), samples ? p.opacity : 1.0);
    SEEDTHREE_WRITE_DEPTH(TransformWorldToHClip(p.position));
}

void ShadowFragment(Varyings i, bool front : SV_IsFrontFace, out float4 color : SV_Target SEEDTHREE_DEPTH)
{
    PlantPoint p = Seen(i, front, 0.5);
    color = 0.0;
    SEEDTHREE_WRITE_DEPTH(PlantClip(PlantCaster(p.position, p.normal)));
}

void DepthFragment(Varyings i, bool front : SV_IsFrontFace, out float4 color : SV_Target SEEDTHREE_DEPTH)
{
    PlantPoint p = Seen(i, front, 0.5);
    color = DeviceDepth(TransformWorldToHClip(p.position)); // (some platforms keep a camera's depth in a colour texture)
    SEEDTHREE_WRITE_DEPTH(TransformWorldToHClip(p.position));
}

void DepthNormalsFragment(Varyings i, bool front : SV_IsFrontFace, out float4 color : SV_Target SEEDTHREE_DEPTH)
{
    PlantPoint p = Seen(i, front, 0.5);
#if defined(_GBUFFER_NORMALS_OCT)
    color = float4(PackFloat2To888(saturate(PackNormalOctQuadEncode(p.normal) * 0.5 + 0.5)), 0.0);
#else
    color = float4(p.normal, 0.0);
#endif
    SEEDTHREE_WRITE_DEPTH(TransformWorldToHClip(p.position));
}

#endif
