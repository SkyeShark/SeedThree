// The far level of a SeedThree plant: one quad that shows the plant from wherever the camera stands, lit by the scene.
// Assets > SeedThree > Make Plant Prefab makes the material from the numbers in the plant's ..._impostor.json.
Shader "SeedThree/Impostor"
{
    Properties
    {
        [NoScaleOffset] _Albedo("Base colour, coverage (A)", 2D) = "black" {}
        [NoScaleOffset] _NormalDepth("Normal (RG), height (B), light through (A)", 2D) = "gray" {}
        _Sphere("Sphere: centre, radius", Vector) = (0, 5, 0, 6)
        _Views("Views a side, texels a view, deepest mip, clear limbs", Vector) = (16, 128, 6, 0)
        _Switch("Switch distance, coverage gain there", Vector) = (100, 1, 0, 0)
        _Crown("Crown: opacity, shadow floor", Vector) = (0.5, 0, 0, 0)
        _Roughness("Roughness near, far", Vector) = (0.6, 0.9, 0, 0)
        _Transmission("Light through leaves (linear)", Vector) = (0.7, 1.2, 0.1, 0)
        _Translucency("Its ambient, distortion, power, scale", Vector) = (0.1, 0.3, 3.5, 0.7)
        _Glow("What sunlit leaves throw on the others; 1: and a leaf shines only on its sunlit side", Vector) = (0, 0, 0, 0)
        _Tone01("Tone: cosine, value, cosine, value", Vector) = (-1, 1, -0.75, 1)
        _Tone23("Tone", Vector) = (-0.5, 1, -0.25, 1)
        _Tone45("Tone", Vector) = (0.5, 1, 1, 1)
    }

    // the beginning of every program in this file
    HLSLINCLUDE
    #pragma target 3.5
    #pragma vertex PlantVertex
    #pragma multi_compile _ LOD_FADE_CROSSFADE
    #pragma multi_compile_instancing
    ENDHLSL

    SubShader // the Universal Render Pipeline
    {
        PackageRequirements
        {
            "com.unity.render-pipelines.universal": "14.0"
        }
        Tags
        {
            "RenderPipeline" = "UniversalPipeline"
            "RenderType" = "TransparentCutout"
            "Queue" = "AlphaTest"
            "IgnoreProjector" = "True"
            "DisableBatching" = "True"
        }
        Cull Off

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForwardOnly" }
            AlphaToMask On

            HLSLPROGRAM
            #pragma fragment ForwardFragment
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _FORWARD_PLUS _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_fragment _ _SCREEN_SPACE_OCCLUSION
            #pragma multi_compile_fragment _ _LIGHT_COOKIES
            #pragma multi_compile _ _LIGHT_LAYERS
            #pragma multi_compile_fog
            #include_with_pragmas "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DOTS.hlsl"
            #include "UniversalPasses.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }
            ColorMask 0

            HLSLPROGRAM
            #pragma fragment ShadowFragment
            #pragma multi_compile _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            #include_with_pragmas "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DOTS.hlsl"
            #define SEEDTHREE_SHADOW_PASS
            #include "UniversalPasses.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode" = "DepthOnly" }
            ColorMask R

            HLSLPROGRAM
            #pragma fragment DepthFragment
            #include_with_pragmas "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DOTS.hlsl"
            #include "UniversalPasses.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "DepthNormals"
            Tags { "LightMode" = "DepthNormalsOnly" }

            HLSLPROGRAM
            #pragma fragment DepthNormalsFragment
            #pragma multi_compile_fragment _ _GBUFFER_NORMALS_OCT
            #include_with_pragmas "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DOTS.hlsl"
            #include "UniversalPasses.hlsl"
            ENDHLSL
        }
    }

    SubShader // the built-in render pipeline
    {
        Tags
        {
            "RenderType" = "SeedThree"
            "Queue" = "AlphaTest"
            "IgnoreProjector" = "True"
            "DisableBatching" = "True"
        }
        Cull Off

        Pass
        {
            Name "ForwardBase"
            Tags { "LightMode" = "ForwardBase" }

            HLSLPROGRAM
            #pragma fragment ForwardFragment
            #pragma multi_compile_fwdbase
            #pragma multi_compile_fog
            #include "BuiltInPasses.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "ForwardAdd"
            Tags { "LightMode" = "ForwardAdd" }
            Blend One One
            ZWrite Off

            HLSLPROGRAM
            #pragma fragment ForwardFragment
            #pragma multi_compile_fwdadd_fullshadows
            #pragma multi_compile_fog
            #define SEEDTHREE_ADDED_LIGHT
            #include "BuiltInPasses.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }

            HLSLPROGRAM
            #pragma fragment ShadowFragment
            #pragma multi_compile_shadowcaster
            #define SEEDTHREE_SHADOW_PASS
            #include "BuiltInPasses.hlsl"
            ENDHLSL
        }
    }
}
