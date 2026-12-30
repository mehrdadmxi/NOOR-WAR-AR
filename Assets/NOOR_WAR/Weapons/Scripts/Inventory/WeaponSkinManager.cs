using UnityEngine;
using NoorWar.Weapons.Core;

namespace NoorWar.Weapons.Inventory
{
    public class WeaponSkinManager : MonoBehaviour
    {
        private MaterialPropertyBlock _propBlock;

        private void Awake()
        {
            _propBlock = new MaterialPropertyBlock();
        }

        public void ApplySkin(GameObject weaponRoot, WeaponData data, string skinId)
        {
            if (weaponRoot == null || data == null || data.availableSkins == null) return;

            WeaponSkinProfile selected = default;
            bool found = false;

            foreach (WeaponSkinProfile skin in data.availableSkins)
            {
                if (skin.skinId == skinId)
                {
                    selected = skin;
                    found = true;
                    break;
                }
            }

            if (!found && data.availableSkins.Length > 0)
            {
                selected = data.availableSkins[0];
                found = true;
            }

            if (!found) return;

            Renderer[] renderers = weaponRoot.GetComponentsInChildren<Renderer>(true);
            foreach (Renderer rend in renderers)
            {
                if (rend.gameObject.name.Contains("Accent") && selected.accentMaterial != null)
                {
                    rend.sharedMaterial = selected.accentMaterial;
                }
                else if (selected.receiverMaterial != null)
                {
                    rend.sharedMaterial = selected.receiverMaterial;
                }

                rend.GetPropertyBlock(_propBlock);
                _propBlock.SetColor("_EmissionColor", selected.laserColor * 1.4f);
                rend.SetPropertyBlock(_propBlock);
            }
        }
    }
}
