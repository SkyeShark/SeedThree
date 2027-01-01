// How much of the plant's pixels the level has that a vertex belongs to, 0 to 1, the same for the whole plant. Between two distances one
// level hands over to the next, and the mesh holds both there: make_plant.py writes the two into Range, and the level has nothing at the
// first and everything at the second. The level that goes has its share below zero: its pixels are the others (HandOverPixel.hlsl).
// Aside, the second output: where the camera is from the middle of the plant, in radii of its sphere, along the axes of the world.
//
// This is the body of a Custom node in the vertex shader. make_plant.py gives it its pins. Forward, Right and Up are the axes of the mesh
// in the world, as long as the plant is scaled.

// Unreal picks a level by how large the plant's sphere looks. That size is worth this distance, in metres, from a plant of size 1 through a
// lens of 50 degrees, for which the distances are meant (tan 25 degrees = 0.4663, a metre is 100 units). While a shadow map is drawn the
// camera is still the one of the picture, so a plant's shadow hands over with it.
float3 from = Camera - Middle;
float size = sqrt(max(dot(Forward, Forward), max(dot(Right, Right), dot(Up, Up))));
float away = length(Forward * from.x + Right * from.y + Up * from.z) / size * min(TanHalfView.x, TanHalfView.y) / 46.63;
// (without perspective a plant looks as large from anywhere: that size is worth the distance)
if (View.ViewToClip._44 >= 1.0) away = 1.0 / (size * max(View.ViewToClip._11, View.ViewToClip._22) * 46.63);

from = (Camera - Centre) / (Size * size);
Aside = Forward * from.x + Right * from.y + Up * from.z;

// (the distances are written plus 1000; lower numbers are a level that stays)
float share = Range.x < 1000.0 ? 1.0 : saturate((away + 1000.0 - Range.x) / (Range.y - Range.x));
return Range.x > Range.y ? -share : share;
