// The near levels of a SeedThree plant: bark, leaves, needles, and the cards that picture whole twigs.
// plant.gdshader draws them from one side, plant_two_sided.gdshader from both.

#include "plant_light.gdshaderinc"

uniform sampler2D color_picture : source_color, hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable; // alpha: where there is leaf
uniform sampler2D relief_picture : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D rough_picture : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable; // green: roughness
uniform sampler2D light_picture : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable; // (linear) x transmission: the light through a leaf
uniform vec3 tint = vec3(1.0);
uniform float rough = 1.0;
uniform vec3 transmission; // 0: no leaf

uniform bool cut_out; // it has gaps, where the picture's alpha is under the cut
uniform float cuts[12]; // for each mip level its own
uniform float deepest = 0.0; // the last level that has one
uniform vec3 haze = vec3(99.0, 1.0, 1.0); // a crown of threads becomes a haze: from this level on each pixel cuts at a share of its own, y to z
uniform float shadow_cut = 1.0; // the share of the cut above which a texel casts a shadow
uniform float by_share; // needles and spines, thinner than a pixel: drawn by the share of it that they cover, alpha x this
uniform bool card; // the normals are the crown's, bent outward, the same for both sides of a card
uniform bool single; // and each card, or tuft, is one leaf (not a whole twig)

varying vec3 outward; // the file's normal, never turned round
varying flat float number; // of the card

float sky_seen(float way) { // the share of the sky that one side of a leaf sees past its neighbours, by how far it faces out of the crown
	return smoothstep(-0.7, 0.7, way) * 0.75 + 0.25;
}

void vertex() {
	vec3 stands = (MODEL_MATRIX * vec4(center, 1.0)).xyz;
	size = SeedThreeSize(MODEL_MATRIX);
	middle = (VIEW_MATRIX * vec4(stands, 1.0)).xyz;
	shares = SeedThreeShares(distance(MAIN_CAM_INV_VIEW_MATRIX[3].xyz, stands) / size);
	outward = MODELVIEW_NORMAL_MATRIX * NORMAL;
	number = float((VERTEX_ID / 4) % 61);
	if (shares.x <= 0.0 || shares.y >= 1.0) {
		VERTEX = center; // (a plant of a forest that another level draws)
	}
}

void fragment() {
	// (all that asks the pixels beside this one comes first: the cut below throws some of them away)
	vec2 across = dFdx(UV), down = dFdy(UV), wide = vec2(textureSize(color_picture, 0));
	vec3 place_x = dFdx(VERTEX), place_y = dFdy(VERTEX);
	vec4 texel = texture(color_picture, UV);
	vec3 bend = texture(relief_picture, UV).rgb;
	through = texture(light_picture, UV).rgb * transmission * COLOR.g;
	ROUGHNESS = texture(rough_picture, UV).g * rough;

	vec2 pixel = FRAGCOORD.xy + SeedThreeTurn(PROJECTION_MATRIX, VIEWPORT_SIZE);
	if (cut_out) {
		// Far away a texel of a mipmap is a share of leaf and gap. Each level has an alpha cut of its own, which leaves as much leaf as
		// there is up close: one for all would close dense cards up with distance, and empty sparse ones.
		float texels = max(length(across * wide), length(down * wide)), level = log2(max(texels, 1e-6)), lod = clamp(level, 0.0, deepest);
		texel = textureLod(color_picture, UV, by_share > 0.0 ? max(level, 0.0) : lod);
		int below = int(lod);
		float alpha = texel.a * COLOR.a, cut = mix(cuts[below], cuts[min(below + 1, 11)], fract(lod));
		if (by_share > 0.0) {
			// (near by the plain alpha at its cut. Each card lays a pattern of its own, or the gaps of one would lie over the gaps of the next.)
			float fine = smoothstep(1.5, 4.0, texels);
			alpha *= mix(1.0, by_share, fine);
			cut = mix(cuts[0], SeedThreePattern(pixel + number * 5.588238) * 0.94 + 0.03, fine);
		} else {
			cut *= IN_SHADOW_PASS ? shadow_cut : mix(1.0, mix(haze.y, haze.z, SeedThreeRandom(pixel)), clamp(level - haze.x, 0.0, 1.0));
		}
		if (alpha <= cut) {
			discard;
		}
	}
	if (!SeedThreeShows(pixel)) {
		discard;
	}

	thrown = SeedThreeTexel(texel).rgb * tint * COLOR.rgb;
	SPECULAR = 0.5;
	kind = vec2(0.0);
	place = SeedThreePlaceOf(VERTEX);
	vec3 open = thrown; // what it makes of the sky's light
	if (card) {
		// the plane of the leaf, on the side that is seen, and which way its picture runs on it
		vec3 face = cross(place_x, place_y);
		float turned = dot(face, VIEW) < 0.0 ? -1.0 : 1.0;
		blade = face * turned / max(length(face), 1e-20);
		vec3 right = cross(place_y, blade) * turned, up = cross(blade, place_x) * turned;
		vec3 to_u = right * across.x + up * down.x, to_v = right * across.y + up * down.y;
		bend = bend * 2.0 - 1.0; // (green leads up in the picture, v down)
		vec3 relief = (to_u * bend.x - to_v * bend.y) * inversesqrt(max(max(dot(to_u, to_u), dot(to_v, to_v)), 1e-20)) * (FRONT_FACING ? 0.9 : -0.9);
		side = normalize(blade + relief);
		vec3 crown = normalize(outward);
		kind.y = single ? 1.0 - smoothstep(8.0, 40.0, length(VERTEX) / size) : 0.0; // (from 40 metres on it is one of many)
		kind.x = glow.a;
		ROUGHNESS = single ? mix(max(ROUGHNESS, 0.7), ROUGHNESS, kind.y) : ROUGHNESS; // (seen from afar its glint is spread over its neighbours' leans)
		NORMAL = normalize(crown + (single ? side * mix(0.3, 0.6, kind.y) : relief));
		// a leaf in a crown sees a part of the sky past its neighbours, and lets through what falls on its far side
		float way = dot(side, crown);
		vec3 seen = thrown * mix(0.8, sky_seen(way), kind.y) + through * mix(0.45, sky_seen(-way), kind.y);
		seen += SeedThreeWax(ROUGHNESS, dot(NORMAL, VIEW)) * (1.0 - kind.y);
		open = mix(thrown, seen, glow.a);
		// (a leaf by itself mirrors it like anything else, but not where the mirrored ray goes back into the crown)
		SPECULAR = mix(0.5, 0.5 * sqrt(kind.y * smoothstep(-0.2, 0.7, dot(reflect(-VIEW, side), crown))), glow.a);
	} else {
		NORMAL_MAP = bend;
	}
	ALBEDO = SeedThreeAlbedo(open * tone_mean);
}
