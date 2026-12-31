// What the near levels of a SeedThree plant (plant.gdshaderinc) and its impostor (impostor.gdshader) have in common: how one level
// hands over to the next, and the light. plant_import.gd sets the numbers; SeedThree's docs/engine-export.md describes them.

#include "seedthree_impostor.gdshaderinc"

uniform vec3 center; // the sphere about the plant, in the mesh's own frame, metres
uniform float radius = 1.0;
uniform vec2 range; // from how many metres to how many this level shows, for a plant of size 1 (y = 0: to any distance)

uniform vec4 tone_a = vec4(-1.0, 1.0, -0.75, 1.0); // cosine, value, cosine, value: a factor on all light, by the cosine between camera and sun
uniform vec4 tone_b = vec4(-0.5, 1.0, -0.25, 1.0);
uniform vec4 tone_c = vec4(0.5, 1.0, 1.0, 1.0);
uniform float tone_mean = 1.0; // the same for light that comes from everywhere
uniform vec4 translucency = vec4(0.028, 0.0, 0.6, 0.165); // ambient, distortion, power, scale of the light through leaves
uniform float many; // 1 for leaves lit as many, 0 for those with a light of their own
uniform float shadow_floor; // a shadow never darkens the plant below this
uniform float crown_opacity = 0.5; // 0: no crown, but a few clear limbs
uniform float shadow_distance = 100.0; // how far the sun's shadows reach (its Max Distance; 0: it has none): past that a crown is
// shaded as a ball, and of clear limbs each its own far side

// the same for the whole plant
varying flat vec3 middle; // the sphere's centre in view space
varying flat float size; // how large this copy of the plant is, 1 as it was made
varying flat vec2 shares; // of the pixels: what this level has of them from the level before it, and what it has lost to the next

// what fragment() tells light()
varying vec3 thrown; // the light that the surface throws back
varying vec3 through; // and what comes through it, both as shares of what falls on it
varying vec3 side; // of a leaf by itself: the side that is seen, with its veins,
varying vec3 blade; // and without them
varying vec2 kind; // x: 1 where it is one of many leaves, lit as one; y: 1 where it is a leaf by itself
varying vec4 place; // from the sphere's centre, in radii; w: 1 where no shadow reaches any more, and the plant shades itself

float SeedThreeSize(mat4 model) {
	return pow(abs(determinant(mat3(model))), 1.0 / 3.0);
}

// A level takes over from the one before it over a tenth of the distance, pixel by pixel. away: metres from the camera to the plant, as if
// it had size 1.
vec2 SeedThreeShares(float away) {
	vec2 past = clamp((away / max(range, 1e-4) - 0.95) * 10.0, 0.0, 1.0);
	return vec2(range.x > 0.0 ? past.x : 1.0, range.y > 0.0 ? past.y : 0.0);
}

// An even pattern over the screen, 0 to 1.
float SeedThreePattern(vec2 pixel) {
	return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}

bool SeedThreeShows(vec2 pixel) {
	float pattern = SeedThreePattern(pixel);
	return pattern < shares.x && pattern >= shares.y;
}

// Temporal antialiasing shifts the picture by a part of a pixel, another one in every frame: then the patterns move with it, and it
// makes them smooth. Without it they stand still.
vec2 SeedThreeTurn(mat4 projection, vec2 viewport) {
	return floor(projection[2].xy * viewport * 32.0) * vec2(5.0, 3.0);
}

// What the wax of leaves of every lean, seen as one, mirrors of the sky: a small share of it, from every side alike. (One mirror with the
// crown's round normal would throw back a sky of its own at the crown's rim, and make it milky.) slant: the cosine between normal and camera.
float SeedThreeWax(float roughness, float slant) {
	return max((0.0129 * roughness - 0.0116) * slant + 0.0281 - 0.0233 * roughness, 0.0);
}

// What a leaf by itself mirrors of the sky, likewise a share of the light around it: by its own side, more at a slant, and none where the
// mirrored ray goes back into the crown. (Godot's own mirror goes by the normal, mostly the crown's: glossy crowns would be grey.)
float SeedThreeGloss(float roughness, vec3 leaf_side, vec3 crown, vec3 normal, vec3 to_camera, vec3 up) {
	float slant = clamp(dot(leaf_side, to_camera), 0.0, 1.0), wide = roughness * 0.5 + 0.15;
	vec3 ray = leaf_side * slant * 2.0 - to_camera;
	vec4 r = vec4(-1.0, -0.0275, -0.572, 0.022) * roughness + vec4(1.0, 0.0425, 1.04, -0.04);
	float a = (min(r.x * r.x, exp2(slant * -9.28)) * r.x + r.y) * 1.04, mirrored = (r.z - a) * 0.04 + r.w + a;
	// (Godot gives the light around the normal; a ray up into the sky brings more than that, one down to the ground less)
	float brings = mix(0.25, 1.0, smoothstep(-wide, wide, dot(ray, up))) / mix(0.25, 1.0, dot(normal, up) * 0.5 + 0.5);
	return mirrored * brings * smoothstep(-0.2, 0.7, dot(ray, crown));
}

vec4 SeedThreePlaceOf(vec3 surface) {
	return vec4((surface - middle) / (radius * size), smoothstep(0.8, 1.0, -surface.z / max(shadow_distance, 1e-3))); // (where Godot fades a sun's shadow out)
}

void light() {
	vec3 to_camera = PROJECTION_MATRIX[3][3] > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(-middle); // (from the plant)
	float reaches = ATTENUATION, tone = tone_mean;
	if (LIGHT_IS_DIRECTIONAL) {
		tone = SeedThreeTone(dot(to_camera, LIGHT), tone_a, tone_b, tone_c);
		float own = crown_opacity > 0.0 ? SeedThreeOwnShade(place.xyz, LIGHT, crown_opacity) : smoothstep(-0.2, 0.2, dot(NORMAL, LIGHT));
		reaches = mix(shadow_floor, 1.0, reaches * mix(1.0, own, place.w));
	}

	// shares of the light: thrown back, let through, and mirrored by the leaf's wax or the bark
	float falls = clamp(dot(NORMAL, LIGHT), 0.0, 1.0);
	float front = falls / PI, back = SeedThreeShine(VIEW, LIGHT, NORMAL, translucency);
	float mirror = mix(SeedThreeSheen(VIEW, LIGHT, NORMAL, ROUGHNESS) * falls, SeedThreeMany(VIEW, LIGHT, NORMAL), kind.x);
	if (kind.y > 0.0) {
		// Close by each leaf takes the light by its own lean. (Light spreads inside a leaf: it follows the blade, not the veins. And no
		// leaf is flat: its own bending spreads its glint.)
		float on_side = clamp(dot(side, LIGHT), 0.0, 1.0) * smoothstep(-0.12, 0.12, dot(blade, LIGHT));
		front = mix(front, on_side / PI, kind.y);
		back = mix(back, clamp(-dot(blade, LIGHT), 0.0, 1.0) / PI, kind.y);
		mirror = mix(mirror, SeedThreeSheen(VIEW, LIGHT, side, sqrt(sqrt(pow(ROUGHNESS, 4.0) + 0.16))) * on_side, kind.y);
	}
	vec3 sent = (thrown * front + through * back) * reaches;
	if (LIGHT_IS_DIRECTIONAL) {
		sent += (thrown + through + 0.04) * (thrown + through) * 0.12 / PI * kind.x; // what the leaves in the sun throw on one another, and each throws back and lets through of that; before any shadow
	}
	// (LIGHT_COLOR: a white surface that faces the light sends back a PI-th of it. Godot multiplies DIFFUSE_LIGHT by ALBEDO, which is what the
	// surface makes of the sky's light, from both of its sides.)
	DIFFUSE_LIGHT += sent * tone * LIGHT_COLOR / max(ALBEDO, vec3(1e-4));
	SPECULAR_LIGHT += mirror * reaches * tone * LIGHT_COLOR * SPECULAR_AMOUNT;
}
