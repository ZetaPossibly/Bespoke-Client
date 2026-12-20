uniform sampler2D colorTexture;
in vec2 v_textureCoordinates;

out vec4 fragColor;

uniform float blackoutStrength; // 0..1
uniform float redoutStrength;   // 0..1

const vec3  REDOUT_TINT       = vec3(0.55, 0.02, 0.03); // pooled blood, not pure red
const float GREYOUT_FRACTION  = 0.35;  // part of blackout spent on grey-out before tunnel closure
const float VIGNETTE_SOFTNESS = 0.7;   // feather width of the closing tunnel edge
const float MAX_VIGNETTE_R    = 1.6;   // aspect-corrected radius where closure begins
const float REDOUT_DARKEN_AT  = 0.8;   // extreme -Gz also loses vision, just red-tinted first

float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
    vec2 uv = v_textureCoordinates;
    vec4 srcColor = texture(colorTexture, uv);
    vec3 color = srcColor.rgb;

    // Aspect-corrected distance from screen center keeps the vignette circular.
    vec2 aspect = vec2(czm_viewport.z / czm_viewport.w, 1.0);
    vec2 centered = (uv - 0.5) * aspect;
    float dist = length(centered);

    // +Gz: peripheral colour loss (grey-out), then tunnel vision, then blackout.
    float bo = clamp(blackoutStrength, 0.0, 1.0);

    float greyAmount = clamp(bo / GREYOUT_FRACTION, 0.0, 1.0);
    vec3 desatColor = mix(color, vec3(luma(color)), greyAmount);

    float closureT = clamp((bo - GREYOUT_FRACTION) / (1.0 - GREYOUT_FRACTION), 0.0, 1.0);
    // Edge sweeps from MAX_VIGNETTE_R down past 0 so center goes black at bo = 1.
    float edge = mix(MAX_VIGNETTE_R, -VIGNETTE_SOFTNESS, closureT);
    float vigMask = 1.0 - smoothstep(edge - VIGNETTE_SOFTNESS, edge, dist);

    vec3 blackoutColor = desatColor * vigMask;

    // -Gz: blood pools toward the head. Faster onset, whole field reddens.
    float ro = clamp(redoutStrength, 0.0, 1.0);

    vec3 redoutColor = mix(color, REDOUT_TINT, ro * 0.85);
    float extremeDarken = mix(1.0, 0.15, smoothstep(REDOUT_DARKEN_AT, 1.0, ro));
    redoutColor *= extremeDarken;

    // Additive delta-combine: each effect is identity at strength 0, so both
    // can be nonzero without blowing up (nonphysical, but stable).
    vec3 delta = (blackoutColor - color) + (redoutColor - color);
    vec3 finalColor = clamp(color + delta, 0.0, 1.0);

    fragColor = vec4(finalColor, srcColor.a);
}
