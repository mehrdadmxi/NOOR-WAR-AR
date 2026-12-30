using System;
using UnityEngine;

namespace NoorWar.Weapons.Core
{
    public class WeaponTarget : MonoBehaviour
    {
        [Header("Target Vitality")]
        [SerializeField] private float maxHealth = 100f;
        [SerializeField] private float maxShield = 50f;
        [SerializeField] private float respawnDelay = 3.5f;

        [Header("Feedback")]
        [SerializeField] private Renderer targetRenderer;
        [SerializeField] private GameObject shieldHitFxPrefab;
        [SerializeField] private GameObject eliminationExplosionPrefab;
        [SerializeField] private AudioClip shieldHitClip;
        [SerializeField] private AudioClip eliminationClip;

        private float _health;
        private float _shield;
        private bool _isEliminated;
        private MaterialPropertyBlock _propBlock;

        public event Action<WeaponTarget, float, bool> OnDamaged;
        public event Action<WeaponTarget> OnEliminated;

        public float Health => _health;
        public float Shield => _shield;
        public float MaxHealth => maxHealth;
        public float MaxShield => maxShield;
        public bool IsActive => !_isEliminated;

        private void Awake()
        {
            _propBlock = new MaterialPropertyBlock();
            ResetTarget();
        }

        public void ResetTarget()
        {
            _health = maxHealth;
            _shield = maxShield;
            _isEliminated = false;
            gameObject.SetActive(true);
            UpdateVisualTint(Color.cyan, 0f);
        }

        public void TakeDamage(float damage, Vector3 hitPoint, Vector3 hitNormal)
        {
            if (_isEliminated || damage <= 0f) return;

            float remaining = damage;
            bool hitShield = false;

            if (_shield > 0f)
            {
                float shieldAbsorbed = Mathf.Min(_shield, remaining);
                _shield -= shieldAbsorbed;
                remaining -= shieldAbsorbed;
                hitShield = true;

                if (shieldHitFxPrefab != null)
                {
                    Instantiate(shieldHitFxPrefab, hitPoint, Quaternion.LookRotation(hitNormal));
                }
                if (shieldHitClip != null)
                {
                    AudioSource.PlayClipAtPoint(shieldHitClip, hitPoint, 0.7f);
                }
            }

            if (remaining > 0f)
            {
                _health = Mathf.Max(0f, _health - remaining);
            }

            UpdateVisualTint(hitShield ? new Color(0.02f, 0.71f, 0.83f) : new Color(0.94f, 0.27f, 0.27f), 1.5f);
            OnDamaged?.Invoke(this, damage, hitShield);

            if (_health <= 0f)
            {
                Eliminate(hitPoint);
            }
        }

        private void Eliminate(Vector3 hitPoint)
        {
            _isEliminated = true;
            if (eliminationExplosionPrefab != null)
            {
                Instantiate(eliminationExplosionPrefab, transform.position, Quaternion.identity);
            }
            if (eliminationClip != null)
            {
                AudioSource.PlayClipAtPoint(eliminationClip, hitPoint, 0.9f);
            }

            OnEliminated?.Invoke(this);
            gameObject.SetActive(false);

            if (respawnDelay > 0f)
            {
                Invoke(nameof(ResetTarget), respawnDelay);
            }
        }

        private void UpdateVisualTint(Color emissionColor, float intensity)
        {
            if (targetRenderer == null) return;
            targetRenderer.GetPropertyBlock(_propBlock);
            _propBlock.SetColor("_EmissionColor", emissionColor * intensity);
            targetRenderer.SetPropertyBlock(_propBlock);
        }
    }
}
