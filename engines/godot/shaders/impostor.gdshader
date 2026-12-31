// The far level of a SeedThree plant: one quad that faces whoever looks at it, the camera or the sun that draws its shadow map, and
// shows the pictures that were taken nearest to that direction. seedthree_impostor.gdshaderinc finds what a pixel sees.
shader_type spatial;
render_mode cull_disabled, skip_vertex_transform;

#include "plant_light.gdshaderinc"

uniform sampler2D albedo : source_color, filter_linear_mipmap, repeat_disable;
uniform sampler2D normal_depth : filter_linear_mipmap, repeat_disable;
uniform vec3 views = vec3(16.0, 128.0, 6.0); // along a side of the atlas, texels along a side of a view, the deepest mip level
uniform float limbs; // 1 for a plant of few, clear limbs, 2 where they are bare
uniform float cover_gain = 1.0;
uniform vec2 rough = vec2(0.6, 0.9); // its roughness near, and far off
uniform vec3 transmission; // the light through a leaf
uniform float snow : hint_range(0.0, 1.0);

varying flat vec4 eye; // who looks at it, in the plant's own frame: see seedthree_impostor.gdshaderinc
varying vec3 quad; // the place on the quad, likewise
varying flat vec3 axis_x; // that frame in view space
varying flat vec3 axis_y;
varying flat vec3 axis_z;
varying flat vec2 at_switch;

void vertex() {
	vec3 stands = (MODEL_MATRIX * vec4(center, 1.0)).xyz;
	size = SeedThreeSize(MODEL_MATRIX);
	middle = (VIEW_MATRIX * vec4(stands, 1.0)).xyz;
	float away = distance(MAIN_CAM_INV_VIEW_MATRIX[3].xyz, stands) / size;
	shares = SeedThreeShares(away);
	at_switch = IN_SHADOW_PASS || range.x <= 0.0 ? vec2(1.0, 0.0) : SeedThreeAtSwitch(away, range.x, cover_gain);

	mat4 into = inverse(MODEL_MATRIX);
	eye = PROJECTION_MATRIX[3][3] > 0.5 ? vec4(normalize(mat3(into) * INV_VIEW_MATRIX[2].xyz), 0.0) : vec4(((into * INV_VIEW_MATRIX[3]).xyz - center) / radius, 1.0);
	quad = SeedThreeQuad(eye, UV * 2.0 - 1.0);
	mat3 axes = mat3(VIEW_MATRIX * MODEL_MATRIX) * radius;
	axis_x = axes[0];
	axis_y = axes[1];
	axis_z = axes[2];
	VERTEX = shares.x > 0.0 ? middle + axes * quad : middle; // (a plant of a forest that a nearer level draws has no quad)
	NORMAL = normalize(axes * eye.xyz);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	// This renderer looks shadows up between the places of the vertices, not at the surface that a pixel finds: in the middle of the plant,
	// where all lies in its own shade. So for that they stand before it, and it shades itself as where shadows end (see fragment()).
	POSITION = PROJECTION_MATRIX * vec4(VERTEX, 1.0);
	VERTEX += NORMAL * radius * size;
#endif
}

void fragment() {
	vec2 pixel = FRAGCOORD.xy + SeedThreeTurn(PROJECTION_MATRIX, VIEWPORT_SIZE);
	SeedThreeImpostor p = SeedThreeImpostor(radius, views.x, views.y, views.z, limbs, snow);
	SeedThreeSurface s = SeedThreeSurfaceAt(p, albedo, normal_depth, eye, quad, dFdx(quad), dFdy(quad), at_switch, SeedThreeRandom(pixel));
	if (s.opacity < 0.5 || !SeedThreeShows(pixel)) {
		discard;
	}

	// The surface, not the quad, has the depth and the light. (In a shadow map it stands one step of the 8-bit heights deeper, times the
	// texels that a pixel averages, or it would lie in its own shadow.)
	vec3 position = s.position - (IN_SHADOW_PASS ? normalize(eye.xyz) * exp2(s.lod) / 127.5 : vec3(0.0));
	vec3 surface = middle + axis_x * position.x + axis_y * position.y + axis_z * position.z;
	vec4 clip = PROJECTION_MATRIX * vec4(surface, 1.0);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	DEPTH = clip.z / clip.w * 0.5 + 0.5;
#else
	DEPTH = clip.z / clip.w;
#endif
	LIGHT_VERTEX = surface;

	// (a normal goes the way of the planes it stands on, also on a plant that is stretched or mirrored)
	vec3 over_x = cross(axis_y, axis_z), over_y = cross(axis_z, axis_x), over_z = cross(axis_x, axis_y);
	NORMAL = normalize(over_x * s.normal.x + over_y * s.normal.y + over_z * s.normal.z) * (dot(axis_x, over_x) < 0.0 ? -1.0 : 1.0);
	side = NORMAL;
	blade = NORMAL;

	float leaf = smoothstep(0.004, 0.03, s.leaf);
	thrown = s.color;
	through = transmission * s.leaf;
	kind = vec2(leaf * glow.a, 0.0);
	place = SeedThreePlaceOf(surface);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	place.w = 1.0;
#endif
	ROUGHNESS = SeedThreeRoughness(rough, s.lod);
	SPECULAR = 0.5 * (1.0 - kind.x);
	// what it makes of the sky's light: a leaf in a crown sees four fifths of the sky past its neighbours, lets through some of what falls on its
	// far side, and mirrors a little
	vec3 open = thrown * mix(1.0, 0.8, kind.x) + through * 0.45 * glow.a + SeedThreeWax(ROUGHNESS, dot(NORMAL, VIEW)) * kind.x;
	ALBEDO = SeedThreeAlbedo(open * tone_mean);
}
