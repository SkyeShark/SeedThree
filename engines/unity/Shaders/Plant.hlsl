// What SeedThree's two shaders have in common, in either render pipeline. The pipeline's file (UniversalPasses.hlsl,
// BuiltInPasses.hlsl) includes this one, after it has said who looks and where the sun is: Viewer(), InShadowMap(), SunDirection().

#ifndef SEEDTHREE_PLANT_INCLUDED
#define SEEDTHREE_PLANT_INCLUDED

#include "seedthree_impostor.hlsl"

// A plant's file is right-handed, as glTF is, and Unity's glTF importers mirror x to bring it into their left-handed space. The
// impostor's numbers and pictures are in the file's own frame: this leads from one to the other, both ways.
float3 Mirrored(float3 v) { return float3(-v.x, v.yz); }

// A direction of the world in the plant's own frame.
float3 InPlant(float3 direction) { return normalize(Mirrored(mul((float3x3)UNITY_MATRIX_I_M, direction))); }

// Who looks at the plant (or whose shadow map is drawn), from the centre of its sphere in radii: see seedthree_impostor.hlsl.
float4 EyeOf(float4 sphere)
{
    float4 viewer = Viewer(), eye;
    if (viewer.w > 0.0) eye = float4((Mirrored(mul(UNITY_MATRIX_I_M, viewer).xyz) - sphere.xyz) / sphere.w, 1.0);
    else eye = float4(InPlant(viewer.xyz), 0.0);
    return eye;
}

struct PlantPoint            // what a pixel shows, for the light to fall on; all of it in the world
{
    float3 position, normal;
    float3 color;
    float opacity;           // how much of the pixel it fills; where a pixel has one sample, it is drawn from 0.5 on
    float roughness;
    float3 through;          // the colour of the light that comes through a leaf from behind
    float leaf;              // 1 on leaves, 0 on wood: the leaves of a crown light each other
    float sheen;             // a factor on what its skin throws back
    float ownShade;          // the share of the sun that arrives where no shadow map reaches
    float3 shadowPosition;   // the place that is looked up in the shadow map
};

#if defined(SEEDTHREE_LEAVES)
#include "LeavesSurface.hlsl"
#else
#include "ImpostorSurface.hlsl"
#endif

// A fragment function ends its list of outputs with SEEDTHREE_DEPTH, and its body with SEEDTHREE_WRITE_DEPTH: the impostor's surface
// has a depth of its own.
#if defined(SEEDTHREE_OWN_DEPTH)
#define SEEDTHREE_DEPTH , out float depth : SV_Depth
#define SEEDTHREE_WRITE_DEPTH(clipPosition) depth = DeviceDepth(clipPosition)
#else
#define SEEDTHREE_DEPTH
#define SEEDTHREE_WRITE_DEPTH(clipPosition)
#endif

float DeviceDepth(float4 clipPosition)
{
    float z = clipPosition.z / clipPosition.w;
#if (defined(SHADER_API_GLCORE) && !defined(SHADER_API_SWITCH)) || defined(SHADER_API_GLES3)
    z = z * 0.5 + 0.5; // OpenGL's clip space begins at -1
#endif
    return z;
}

#endif
