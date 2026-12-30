using System;
using UnityEngine;

namespace NoorWar.AR
{
    /// <summary>
    /// Grounded AR Zombie & Boss controller that stays aligned with the real-world floor plane,
    /// faces and advances toward the live AR camera position, scales realistically with distance,
    /// and triggers blood/smoke/explosion VFX on impact and elimination.
    /// </summary>
    public sealed class NoorAREnemyAI : MonoBehaviour
    {
        [Header("Combat Stats")]
        [SerializeField] private float maxHealth = 120f;
        [SerializeField] private float moveSpeedMetersPerSec = 0.85f;
        [SerializeField] private float attackRangeMeters = 1.65f;
        [SerializeField] private float attackCooldownSec = 1.4f;
        [SerializeField] private int attackDamage = 18;

        [Header("Real-World VFX Prefabs")]
        [SerializeField] private GameObject bloodSplashPrefab;
        [SerializeField] private GameObject smokePuffPrefab;
        [SerializeField] private GameObject explosionPrefab;
        [SerializeField] private Animator animator;

        public float CurrentHealth { get; private set; }
        public bool IsBoss { get; private set; }
        public bool IsAlive => CurrentHealth > 0f;

        public event Action<NoorAREnemyAI> OnDied;
        public event Action<int> OnPlayerHit;

        private Transform _targetCamera;
        private float _groundY;
        private float _nextAttackTime;
        private NoorSharedARManager _sharedAr;

        public void Initialize(Transform cameraTransform, float groundY, bool isBoss, NoorSharedARManager sharedAr = null)
        {
            _targetCamera = cameraTransform;
            _groundY = groundY;
            IsBoss = isBoss;
            _sharedAr = sharedAr;

            maxHealth = isBoss ? 900f : 120f;
            moveSpeedMetersPerSec = isBoss ? 0.58f : 0.92f;
            attackDamage = isBoss ? 32 : 16;
            CurrentHealth = maxHealth;

            transform.localScale = isBoss ? Vector3.one * 1.95f : Vector3.one;
            Vector3 p = transform.position;
            p.y = _groundY;
            transform.position = p;
        }

        private void Update()
        {
            if (!IsAlive || _targetCamera == null) return;

            Vector3 toTarget = _targetCamera.position - transform.position;
            toTarget.y = 0f;
            float dist = toTarget.magnitude;

            if (dist > 0.05f)
            {
                Quaternion targetRot = Quaternion.LookRotation(toTarget.normalized, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, Time.deltaTime * 6f);
            }

            if (dist > attackRangeMeters)
            {
                Vector3 nextPos = transform.position + toTarget.normalized * (moveSpeedMetersPerSec * Time.deltaTime);
                nextPos.y = _groundY; // Keep feet locked to detected real-world ground plane
                transform.position = nextPos;
                if (animator != null) animator.SetBool("Walking", true);
            }
            else
            {
                if (animator != null) animator.SetBool("Walking", false);
                if (Time.time >= _nextAttackTime)
                {
                    _nextAttackTime = Time.time + attackCooldownSec;
                    if (animator != null) animator.SetTrigger("Attack");
                    OnPlayerHit?.Invoke(attackDamage);
                }
            }
        }

        public void ApplyHit(float damage, Vector3 hitPoint, Vector3 hitNormal)
        {
            if (!IsAlive) return;
            CurrentHealth = Mathf.Max(0f, CurrentHealth - damage);

            if (bloodSplashPrefab != null)
            {
                Instantiate(bloodSplashPrefab, hitPoint, Quaternion.LookRotation(hitNormal));
            }
            if (smokePuffPrefab != null)
            {
                Instantiate(smokePuffPrefab, hitPoint, Quaternion.identity);
            }

            if (CurrentHealth <= 0f)
            {
                if (explosionPrefab != null)
                {
                    Instantiate(explosionPrefab, transform.position + Vector3.up * 0.9f, Quaternion.identity);
                }
                if (animator != null) animator.SetTrigger("Die");
                OnDied?.Invoke(this);
                Destroy(gameObject, IsBoss ? 1.8f : 1.1f);
            }
        }

        public Vector3 GetSharedAnchorLocalPosition()
        {
            return _sharedAr != null
                ? _sharedAr.LocalToShared(transform.position)
                : transform.position;
        }
    }
}
