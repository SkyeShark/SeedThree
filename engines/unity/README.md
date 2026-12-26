# `<name>` in Unity

Shaders and an editor script that make a prefab out of the files beside this folder: the plant's levels of detail in a LOD
Group, the last of them an octahedral impostor, the plant pictured from 256 directions and drawn as one quad that shows the
pictures nearest to the camera, lit by your scene.

It is written for Unity 2022.3 and newer, for the Universal Render Pipeline and the built-in one. The High Definition Render
Pipeline is not covered.

**It has not been opened in a Unity editor yet.** The shaders were compiled against Unity's own sources (URP 14.0, 17.0, 17.3
and 17.7, the built-in pipeline of 2022.3 and 6000.3) and drawn with them outside of Unity; the calls of the editor script were
checked against Unity's C# reference source for 2022.3 and 6000.3.

## Make the prefab

1. Unity reads `.glb` files through a package, glTFast. Open *Window > Package Manager*, choose *+ > Install package by name*
   (*Add package by name* in 2022.3) and enter `com.unity.cloud.gltfast`.
2. Copy this folder, `unity`, into your project's `Assets`; or leave it where it is and add it as a local package, with
   *+ > Install package from disk* and its `package.json`. Once is enough for all plants: a second copy clashes with the first.
3. Copy `<name>.glb`, `<name>_impostor.json`, `<name>_impostor_albedo.png` and `<name>_impostor_normal_depth.png` into a folder
   in `Assets`.
4. Right-click `<name>_impostor.json` and choose *SeedThree > Make Plant Prefab*.

`<name>.prefab` appears beside it. Drag it into a scene, or give it to a terrain as a tree. Its materials and the pictures of its
leaves are in the folder `<name>_prefab`. Do the same again when you have saved the plant anew: everything is updated in its
place.

## Good to know

- One unit is a metre. The plant stands at the origin, sunk a little into the ground at y = 0. Every copy can have its own turn,
  lean and size, also an uneven one.
- Unity's space is left-handed, so the glTF importer mirrors x. The impostor's shader does the same and turns with the levels
  before it. Its material belongs to that import: a model brought in another way, unmirrored, would face elsewhere.
- The levels change where they do in SeedThree, for a lens of 50 degrees. Move them in the prefab's LOD Group; the project's
  *Quality > LOD Bias* moves all of them. They fade into each other where cross-fading is on (*LOD Cross Fade* in the URP asset).
- Bark is drawn with the glTF importer's material, leaves and impostor with the two here, `SeedThree/Leaves` and
  `SeedThree/Impostor`: light comes through the leaves, and both sides of a leaf are lit as the crown is.
- Both take the light of the sun and of other lamps with their shadows, of the sky or light probes, and of reflections. They
  leave out lightmaps, adaptive probe volumes and decals.
- Within the shadow distance a crown shades itself by the shadow map, beyond it by an estimate from its shape. If near leaves
  look too dark, raise the depth bias of the sun's shadow: they shade themselves.
- In URP, leaf edges are smooth with MSAA. Temporal antialiasing works on plants that stand still.
- For a forest use the prefab, terrain trees, or `Graphics.RenderMeshInstanced` with the impostor's quad and material.
- `Shader.SetGlobalFloat("_SeedThreeSnow", 0.7f)` lays snow on every impostor, 0 to 1. The nearer levels do not have it.
- On a PC the impostor's two pictures take 5 and 21 MB, four times that with views of 256 texels. The second one is left
  uncompressed: block compression bends the normals in it by 3 to 7 degrees. Where memory is short, set its *Compression* to
  *High Quality*, and it takes no more than the first.
- Use the linear colour space (*Project Settings > Player > Color Space*).
