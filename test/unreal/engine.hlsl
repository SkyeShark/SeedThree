// What a material finds in Unreal's shaders, as far as engines/unreal/ asks for it, in small: enough to compile a material without the engine.
// test/engine-unreal.test.js writes the material's graph as HLSL, as Unreal does, and puts it in the place of the line MATERIAL.
//
// Set from outside, each 0 or 1: VERTEXSHADER, PIXELSHADER, RAYHITGROUPSHADER (the stage), SHADOW_DEPTH_SHADER (whether a shadow map is drawn).

#define MaterialFloat float
#define MaterialFloat2 float2
#define MaterialFloat3 float3
#define MaterialFloat4 float4

#if RAYHITGROUPSHADER // (a ray has no neighbours, so no level of a texture follows from them)
#define Texture2DSample(Tex, Sampler, UV) Tex.SampleLevel(Sampler, UV, 0)
#else
#define Texture2DSample(Tex, Sampler, UV) Tex.Sample(Sampler, UV)
#endif

struct FViewUniforms
{
    float4x4 WorldToClip, WorldToShadowMap, ViewToClip;
    float3 ViewRight, ViewUp, ViewForward, CameraOrigin, AtmosphereLight; // (of whoever draws: while a shadow map is drawn, the light)
    float2 TanHalfFieldOfView;
    float TemporalSampleIndex;
    float4 TemporalAAParams, TemporalAAJitter;
    uint StateFrameIndex;
};
#define View ResolvedView
struct FPrimitiveUniforms { float4x4 InstanceToWorld, WorldToInstance; };
cbuffer Engine { FViewUniforms ResolvedView; FPrimitiveUniforms Primitive; };

struct FMaterialVertexParameters
{
    float3 WorldPosition;
    float2 TexCoords[2];
};
struct FMaterialPixelParameters
{
    float2 TexCoords;
    float4 VertexColor, SvPosition;
    float3 WorldPosition_CamRelative, CameraVector;
    float3x3 TangentToWorld;
    float TwoSidedSign;
    float3 Interpolated[5];
};
struct FPixelMaterialInputs { float3 BaseColor, Normal, SubsurfaceColor; float OpacityMask, Roughness, Specular, PixelDepthOffset; };

MATERIAL

struct FInterpolants
{
    float4 Position : SV_Position;
    float2 UV : TEXCOORD0;
    float4 Color : COLOR0;
    float3 Normal : NORMAL0;
    float4 Tangent : TANGENT0;
    float3 World : TEXCOORD1;
    float3 Interpolated[5] : TEXCOORD2;
};

FMaterialPixelParameters PixelParameters(FInterpolants i, float side)
{
    FMaterialPixelParameters p;
    p.TexCoords = i.UV;
    p.VertexColor = i.Color;
    p.SvPosition = i.Position;
    p.WorldPosition_CamRelative = i.World - ResolvedView.CameraOrigin;
    p.CameraVector = normalize(-p.WorldPosition_CamRelative);
    p.TangentToWorld = float3x3(i.Tangent.xyz, cross(i.Normal, i.Tangent.xyz) * i.Tangent.w, i.Normal);
    p.TwoSidedSign = side;
    p.Interpolated = i.Interpolated;
    return p;
}

// (every look of the material goes into a colour, so that no part of it is left out as useless)
float4 Seen(FPixelMaterialInputs m)
{
    return float4(m.BaseColor * m.Specular + m.SubsurfaceColor + m.Normal * m.Roughness, m.OpacityMask + m.PixelDepthOffset);
}

#if VERTEXSHADER

FInterpolants Main(float3 position : POSITION0, float3 normal : NORMAL0, float4 tangent : TANGENT0, float2 uv : TEXCOORD0, float2 uv1 : TEXCOORD1, float4 color : COLOR0)
{
    FMaterialVertexParameters p;
    p.WorldPosition = mul(float4(position, 1.0), Primitive.InstanceToWorld).xyz;
    p.TexCoords[0] = uv;
    p.TexCoords[1] = uv1;
    FInterpolants o;
    o.World = p.WorldPosition + GetMaterialWorldPositionOffset(p, o.Interpolated);
    o.Position = mul(float4(o.World, 1.0), ResolvedView.WorldToClip);
    o.UV = uv;
    o.Color = color;
    o.Normal = normalize(mul((float3x3)Primitive.WorldToInstance, normal));
    o.Tangent = float4(normalize(mul(tangent.xyz, (float3x3)Primitive.InstanceToWorld)), tangent.w);
    return o;
}

#elif PIXELSHADER

float4 Main(FInterpolants i, bool front : SV_IsFrontFace) : SV_Target0
{
    FPixelMaterialInputs m = CalcPixelMaterialInputs(PixelParameters(i, front ? 1.0 : -1.0));
    clip(m.OpacityMask - 0.5);
    return Seen(m);
}

#elif RAYHITGROUPSHADER

struct FPayload { float4 Color; };
struct FHit { float2 Where; };

[shader("closesthit")]
void Main(inout FPayload payload, FHit hit)
{
    FInterpolants i = (FInterpolants)0; // (the engine reads these from the triangle that was hit)
    i.UV = hit.Where;
    i.World = WorldRayOrigin() + WorldRayDirection() * RayTCurrent();
    i.Normal = float3(0.0, 0.0, 1.0);
    i.Tangent = float4(1.0, 0.0, 0.0, 1.0);
    payload.Color = Seen(CalcPixelMaterialInputs(PixelParameters(i, HitKind() == HIT_KIND_TRIANGLE_FRONT_FACE ? 1.0 : -1.0)));
}

#endif
