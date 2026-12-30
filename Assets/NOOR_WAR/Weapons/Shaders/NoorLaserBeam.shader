Shader "NoorWar/MobileLaserBeam"
{
    Properties
    {
        _MainColor ("Core Laser Color", Color) = (0.02, 0.71, 0.83, 1)
        _CoreIntensity ("Core Intensity", Range(1, 8)) = 3.5
        _PulseSpeed ("Pulse Speed", Range(1, 30)) = 14.0
        _FresnelPower ("Edge Glow Falloff", Range(0.5, 6)) = 2.2
    }

    SubShader
    {
        Tags { "RenderType"="Transparent" "Queue"="Transparent" "RenderPipeline"="UniversalPipeline" }
        Blend One One
        ZWrite Off
        Cull Off

        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv : TEXCOORD0;
                float4 color : COLOR;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _MainColor;
                half _CoreIntensity;
                half _PulseSpeed;
                half _FresnelPower;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = IN.uv;
                OUT.color = IN.color;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half distFromCenter = abs(IN.uv.y - 0.5h) * 2.0h;
                half core = pow(saturate(1.0h - distFromCenter), _FresnelPower);
                half wave = 0.82h + 0.18h * sin(IN.uv.x * 24.0h - _Time.y * _PulseSpeed);
                half3 finalCol = _MainColor.rgb * IN.color.rgb * core * _CoreIntensity * wave;
                return half4(finalCol * IN.color.a, core * IN.color.a);
            }
            ENDHLSL
        }
    }
}
