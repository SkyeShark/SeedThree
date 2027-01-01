// Where the camera is from the middle of the plant, in radii of its sphere, along the axes of the world. For the other levels HandOver.hlsl
// reckons it at their vertices; those of the impostor can carry no more numbers, and its pixels know enough to do it themselves.
//
// This is the body of a Custom node in the pixel shader. make_plant.py gives it its pins: PlantX, PlantY and PlantZ are the axes of the
// plant's frame in the world, as long as the plant is scaled, and Eye the camera's place in that frame.
return (PlantX * Eye.x + PlantY * Eye.y + PlantZ * Eye.z) / sqrt(max(dot(PlantX, PlantX), max(dot(PlantY, PlantY), dot(PlantZ, PlantZ))));
