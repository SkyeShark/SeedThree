// Makes the prefab of a SeedThree plant: select the file of it that ends in _impostor.json, then Assets > SeedThree > Make
// Plant Prefab.
//
// The prefab is a LOD Group of the levels in the plant's .glb, which a glTF importer has brought into the project (glTFast,
// com.unity.cloud.gltfast), with the octahedral impostor for its last one. What it needs besides is made in a folder beside
// it that ends in _prefab: the impostor's material and quad, and the leaves' materials with their pictures, taken out of the
// .glb so that Unity can compress them. Made again, all of it is updated in its place.

using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace SeedThree
{
    public static class PlantPrefab
    {
        const string Menu = "Assets/SeedThree/Make Plant Prefab", Ending = "_impostor.json";

        [MenuItem(Menu, true)]
        static bool CanMake() => Selected().Any();

        [MenuItem(Menu)]
        static void MakeSelected()
        {
            foreach (string json in Selected().ToArray())
            {
                try { EditorGUIUtility.PingObject(Make(json)); }
                catch (Exception e) { Debug.LogError($"SeedThree, {json}: {e.Message}"); }
            }
        }

        static IEnumerable<string> Selected() =>
            Selection.assetGUIDs.Select(id => AssetDatabase.GUIDToAssetPath(id)).Where(path => path.EndsWith(Ending));

        /// <summary>Makes the prefab of the plant whose ..._impostor.json lies at this path of the project, and returns it.</summary>
        public static GameObject Make(string json)
        {
            string text = File.ReadAllText(json), folder = Path.GetDirectoryName(json).Replace('\\', '/');
            string name = Path.GetFileName(json).Replace(Ending, ""), made = $"{folder}/{name}_prefab";
            var plant = JsonUtility.FromJson<Plant>(text);
            if (plant.format != "seedthree-impostor" || plant.version != 2 || plant.tone.cosines.Length != 6)
                throw new Exception("this is no impostor that this script can read");
            var model = AssetDatabase.LoadAssetAtPath<GameObject>($"{folder}/{plant.model}");
            if (model == null)
                throw new Exception($"{plant.model} is not imported. That takes a glTF importer: install the package com.unity.cloud.gltfast, then reimport the file");
            if (!AssetDatabase.IsValidFolder(made)) AssetDatabase.CreateFolder(folder, $"{name}_prefab");

            // the impostor
            var material = MaterialAt($"{made}/{name}_impostor.mat", "SeedThree/Impostor", plant, plant.tone, plant.shadowFloor);
            int side = plant.grid * plant.frameSize;
            int limbs = !text.Contains("\"limbs\"") ? 0 : text.Contains("\"bare\"") ? 2 : 1; // (it is true or "bare")
            material.SetTexture("_Albedo", Picture($"{folder}/{plant.albedo}", importer => Atlas(importer, side, true)));
            material.SetTexture("_NormalDepth", Picture($"{folder}/{plant.normalDepth}", importer => Atlas(importer, side, false)));
            material.SetVector("_Views", new Vector4(plant.grid, plant.frameSize, plant.maxMip, limbs));
            material.SetVector("_Switch", new Vector4(plant.distances.Last(), plant.coverGain));
            material.SetVector("_Roughness", new Vector4(plant.roughness, plant.farRoughness));
            material.SetVector("_Transmission", Linear(plant.transmission, 1));
            var center = new Vector3(-plant.center[0], plant.center[1], plant.center[2]); // (glTF importers mirror x)
            var quad = QuadAt($"{made}/{name}_impostor_quad.asset", center, plant.radius);

            var leaves = Leaves(File.ReadAllBytes($"{folder}/{plant.model}"), plant, made);
            Material Ours(Material m) => m != null && leaves.TryGetValue(m.name, out var ours) ? ours : m;

            var root = UnityEngine.Object.Instantiate(model);
            try
            {
                root.name = name;
                GameObject Node(string called) => root.GetComponentsInChildren<Transform>(true).First(t => t.name == called).gameObject;
                var nodes = plant.nodes.Select(node => Node(node)).ToArray();
                foreach (var renderer in root.GetComponentsInChildren<Renderer>(true))
                    renderer.sharedMaterials = renderer.sharedMaterials.Select(m => Ours(m)).ToArray();

                // the impostor in the place of the two crossed cards that stand in for it in the file
                var far = nodes.Last();
                while (far.transform.childCount > 0) UnityEngine.Object.DestroyImmediate(far.transform.GetChild(0).gameObject);
                far.AddComponent<MeshFilter>().sharedMesh = quad;
                far.AddComponent<MeshRenderer>().sharedMaterial = material;

                // Each level ends where the next one's distance begins, and the impostor where it is three pixels tall. A LOD Group
                // counts in shares of the picture's height: what the plant's sphere takes up at that distance through a lens of 50
                // degrees, for which the distances are meant.
                var levels = new List<LOD>();
                for (int i = 0; i < nodes.Length; i++)
                {
                    bool last = i == nodes.Length - 1;
                    if (!last && plant.distances[i] == plant.distances[i + 1]) // never shown
                    {
                        UnityEngine.Object.DestroyImmediate(nodes[i]);
                        continue;
                    }
                    float height = last ? 0.003f : plant.radius / (plant.distances[i + 1] * Mathf.Tan(25 * Mathf.Deg2Rad));
                    levels.Add(new LOD(Mathf.Min(height, 0.99f - 0.01f * i), nodes[i].GetComponentsInChildren<Renderer>(true)));
                }
                var group = root.AddComponent<LODGroup>();
                group.fadeMode = LODFadeMode.CrossFade;
                group.animateCrossFading = true;
                group.SetLODs(levels.ToArray());
                group.localReferencePoint = center;
                group.size = 2 * plant.radius;

                AssetDatabase.SaveAssets();
                return PrefabUtility.SaveAsPrefabAsset(root, $"{folder}/{name}.prefab");
            }
            finally { UnityEngine.Object.DestroyImmediate(root); }
        }

        // ---- the leaves ----

        // Materials for the leaves and twig cards in the .glb, by the name they have there. The glTF importer's own lack the light
        // that comes through a leaf, and turn a card's normal round on its back: every second leaf would be black.
        static Dictionary<string, Material> Leaves(byte[] glb, Plant plant, string folder)
        {
            // a .glb: a head of 12 bytes, then length, kind and text of its JSON, then length, kind and bytes of its data
            int length = BitConverter.ToInt32(glb, 12), data = 28 + length;
            var gltf = JsonUtility.FromJson<Gltf>(Encoding.UTF8.GetString(glb, 20, length));
            var materials = new Dictionary<string, Material>();
            foreach (var m in gltf.materials)
            {
                var light = m.extensions?.KHR_materials_diffuse_transmission;
                if (light == null || light.diffuseTransmissionFactor <= 0 || m.name.StartsWith(plant.nodes.Last())) continue;

                Texture2D PictureOf(TextureRef texture, string kind, Action<TextureImporter> settings)
                {
                    if (texture == null || texture.index < 0) return null;
                    var view = gltf.bufferViews[gltf.images[gltf.textures[texture.index].source].bufferView];
                    string path = $"{folder}/{m.name}_{kind}.png";
                    File.WriteAllBytes(path, new ArraySegment<byte>(glb, data + view.byteOffset, view.byteLength).ToArray());
                    AssetDatabase.ImportAsset(path);
                    return Picture(path, settings);
                }

                var extras = m.extras ?? new Extras();
                var material = MaterialAt($"{folder}/{m.name}.mat", "SeedThree/Leaves", plant, extras.tone, extras.shadowFloor);
                int width = 1, height = 1;
                material.SetTexture("_BaseMap", PictureOf(m.pbrMetallicRoughness.baseColorTexture, "color", importer =>
                {
                    importer.GetSourceTextureWidthAndHeight(out width, out height);
                    importer.filterMode = FilterMode.Trilinear;
                    importer.textureCompression = TextureImporterCompression.CompressedHQ;
                }));
                material.SetTexture("_NormalMap", PictureOf(m.normalTexture, "normal",
                    importer => importer.textureType = TextureImporterType.NormalMap));
                material.SetTexture("_ThroughMap", PictureOf(light.diffuseTransmissionColorTexture, "through",
                    importer => importer.sRGBTexture = false));
                material.SetVector("_Color", Linear(m.pbrMetallicRoughness.baseColorFactor, 1));
                material.SetVector("_Picture", new Vector4(width, height, extras.alphaShadow, extras.byShare));

                // the alpha cut of each mip level; the last goes for all deeper ones, and a leaf that is a blade of its own has none
                float[] cuts = m.alphaMode != "MASK" ? new[] { 0f }
                    : extras.alphaCutoffs?.Length > 0 && extras.byShare == 0 ? extras.alphaCutoffs : new[] { m.alphaCutoff };
                float Cut(int level) => cuts[Math.Min(level, cuts.Length - 1)];
                for (int i = 0; i < 3; i++)
                    material.SetVector($"_Cuts{i}", new Vector4(Cut(4 * i), Cut(4 * i + 1), Cut(4 * i + 2), Cut(4 * i + 3)));
                var haze = extras.alphaHaze;
                material.SetVector("_Haze", haze?.high > 0 ? new Vector4(haze.level, haze.low, haze.high) : new Vector4(99, 1, 1));

                material.SetVector("_Roughness", new Vector4(plant.roughness, 0));
                const float Thickness = 0.7f; // of a leaf, on average
                var through = Linear(light.diffuseTransmissionColorFactor, light.diffuseTransmissionFactor * Thickness);
                through.w = 0;
                var own = extras.lightThrough; // leaves unlike a broad leaf: spines, a Joshua tree's blades
                if (own?.color?.Length == 3)
                {
                    through = Linear(own.color, 1); // (its fourth number: times the vertex colour)
                    material.SetVector("_Translucency", new Vector4(own.ambient, own.distortion, own.power, own.scale));
                    material.SetVector("_Glow", Vector4.zero);
                }
                material.SetVector("_Transmission", through);
                materials[m.name] = material;
            }
            return materials;
        }

        // ---- assets ----

        static Material MaterialAt(string path, string shader, Plant plant, Tone tone, float shadowFloor)
        {
            var material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material == null) AssetDatabase.CreateAsset(material = new Material(Shader.Find(shader)), path);
            material.enableInstancing = true;
            material.SetVector("_Sphere", new Vector4(plant.center[0], plant.center[1], plant.center[2], plant.radius));
            material.SetVector("_Crown", new Vector4(plant.opacity, shadowFloor));
            var through = plant.translucency;
            material.SetVector("_Translucency", new Vector4(through.ambient, through.distortion, through.power, through.scale));
            var glow = plant.crownGlow;
            material.SetVector("_Glow", glow?.Length == 3 ? new Vector4(glow[0], glow[1], glow[2], 1) : Vector4.zero);
            for (int i = 0; i < 6 && tone?.values?.Length == 6; i += 2)
                material.SetVector($"_Tone{i}{i + 1}", new Vector4(tone.cosines[i], tone.values[i], tone.cosines[i + 1], tone.values[i + 1]));
            EditorUtility.SetDirty(material);
            return material;
        }

        static Vector4 Linear(float[] color, float factor)
        {
            if (color == null || color.Length < 3) return new Vector4(factor, factor, factor, 1);
            return new Vector4(color[0] * factor, color[1] * factor, color[2] * factor, 1);
        }

        // The shader puts the corners where they belong; what is stored are their places in the picture, and the bounds of the plant.
        static Mesh QuadAt(string path, Vector3 center, float radius)
        {
            var quad = AssetDatabase.LoadAssetAtPath<Mesh>(path);
            if (quad == null) AssetDatabase.CreateAsset(quad = new Mesh(), path);
            Vector3 Corner(float x, float y) => center + new Vector3(x * radius, y * radius);
            quad.vertices = new[] { Corner(-1, -1), Corner(1, -1), Corner(1, 1), Corner(-1, 1) };
            quad.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(1, 1), new Vector2(0, 1) };
            quad.triangles = new[] { 0, 2, 1, 0, 3, 2 };
            quad.bounds = new Bounds(center, Vector3.one * (2.04f * radius));
            EditorUtility.SetDirty(quad);
            return quad;
        }

        static Texture2D Picture(string path, Action<TextureImporter> settings)
        {
            var importer = (TextureImporter)AssetImporter.GetAtPath(path);
            settings(importer);
            importer.SaveAndReimport();
            return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
        }

        // The impostor's pictures are data, the colour's alpha too: nothing may repaint, sharpen or rescale them. Each texel of a
        // mipmap has to be the plain mean of its four, and read without an edge that repeats.
        static void Atlas(TextureImporter importer, int side, bool color)
        {
            importer.textureType = TextureImporterType.Default;
            importer.sRGBTexture = color;
            importer.alphaSource = TextureImporterAlphaSource.FromInput;
            importer.alphaIsTransparency = false;
            importer.mipmapEnabled = true;
            importer.mipmapFilter = TextureImporterMipFilter.BoxFilter;
            importer.mipMapsPreserveCoverage = false;
            importer.streamingMipmaps = false;
            importer.wrapMode = TextureWrapMode.Clamp;
            importer.filterMode = FilterMode.Trilinear;
            importer.maxTextureSize = side;
            // (block compression takes four channels for one colour: the packed normals would come out 3 to 7 degrees off)
            importer.textureCompression = color ? TextureImporterCompression.CompressedHQ : TextureImporterCompression.Uncompressed;
        }

        // ---- what the files say, as far as it is needed ----
#pragma warning disable 0649 // (JsonUtility fills these fields in)

        [Serializable] class Tone { public float[] cosines, values; }
        [Serializable] class Translucency { public float ambient, distortion, power, scale; }
        [Serializable] class Through : Translucency { public float[] color; }
        [Serializable]
        class Plant // ..._impostor.json
        {
            public string format, model, albedo, normalDepth;
            public int version, grid, frameSize, maxMip;
            public float[] center, distances, transmission, crownGlow;
            public float radius, coverGain, roughness, farRoughness, opacity, shadowFloor;
            public Translucency translucency;
            public Tone tone;
            public string[] nodes;
        }

        [Serializable] class TextureRef { public int index = -1; }
        [Serializable] class Pbr { public float[] baseColorFactor; public TextureRef baseColorTexture; }
        [Serializable] class Haze { public float level, low, high; }
        [Serializable]
        class Extras
        {
            public float[] alphaCutoffs;
            public float alphaShadow = 1, shadowFloor, byShare;
            public Haze alphaHaze;
            public Through lightThrough;
            public Tone tone;
        }
        [Serializable]
        class Transmission
        {
            public float diffuseTransmissionFactor;
            public float[] diffuseTransmissionColorFactor;
            public TextureRef diffuseTransmissionColorTexture;
        }
        [Serializable] class Extensions { public Transmission KHR_materials_diffuse_transmission; }
        [Serializable]
        class GltfMaterial
        {
            public string name, alphaMode;
            public float alphaCutoff = 0.5f;
            public Pbr pbrMetallicRoughness;
            public TextureRef normalTexture;
            public Extras extras;
            public Extensions extensions;
        }
        [Serializable] class GltfTexture { public int source; }
        [Serializable] class GltfImage { public int bufferView; }
        [Serializable] class BufferView { public int byteOffset, byteLength; }
        [Serializable]
        class Gltf // the head of the .glb
        {
            public GltfMaterial[] materials;
            public GltfTexture[] textures;
            public GltfImage[] images;
            public BufferView[] bufferViews;
        }
    }
}
