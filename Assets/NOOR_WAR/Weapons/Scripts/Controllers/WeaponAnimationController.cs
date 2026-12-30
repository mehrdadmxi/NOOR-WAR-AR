using UnityEngine;
using NoorWar.Weapons.Core;

namespace NoorWar.Weapons.Controllers
{
    public class WeaponAnimationController : MonoBehaviour
    {
        [SerializeField] private Animator animator;
        [SerializeField] private Transform recoilPivot;
        [SerializeField] private Transform boltTransform;

        private WeaponData _data;
        private Vector3 _recoilOffset;
        private Vector3 _recoilVelocity;
        private float _boltKick;
        private float _swayTime;

        private void Awake()
        {
            if (animator == null) animator = GetComponentInChildren<Animator>();
            if (recoilPivot == null) recoilPivot = transform;
            if (boltTransform == null) boltTransform = transform.Find("Bolt");
        }

        public void Configure(WeaponData data)
        {
            _data = data;
            if (animator != null && data.animatorController != null)
            {
                animator.runtimeAnimatorController = data.animatorController;
            }
        }

        public void TriggerFire(float recoilAmount)
        {
            if (animator != null && _data != null)
            {
                animator.SetTrigger(_data.fireTrigger);
            }
            _recoilVelocity += new Vector3(0f, recoilAmount * 0.35f, -recoilAmount * 1.4f);
            _boltKick = 1f;
        }

        public void TriggerReload()
        {
            if (animator != null && _data != null)
            {
                animator.SetTrigger(_data.reloadTrigger);
            }
        }

        public void TriggerInspect()
        {
            if (animator != null && _data != null)
            {
                animator.SetTrigger(_data.inspectTrigger);
            }
        }

        private void LateUpdate()
        {
            _swayTime += Time.deltaTime;
            float idleY = Mathf.Sin(_swayTime * 1.8f) * 0.0022f;
            float idleX = Mathf.Cos(_swayTime * 1.1f) * 0.0014f;

            _recoilVelocity = Vector3.Lerp(_recoilVelocity, Vector3.zero, Time.deltaTime * 16f);
            _recoilOffset = Vector3.Lerp(_recoilOffset + _recoilVelocity * Time.deltaTime * 10f, Vector3.zero, Time.deltaTime * 14f);

            if (recoilPivot != null)
            {
                recoilPivot.localPosition = _recoilOffset + new Vector3(idleX, idleY, 0f);
                recoilPivot.localRotation = Quaternion.Euler(-_recoilOffset.z * 95f, 0f, 0f);
            }

            if (boltTransform != null && _boltKick > 0.001f)
            {
                _boltKick = Mathf.MoveTowards(_boltKick, 0f, Time.deltaTime * 8f);
                boltTransform.localPosition = new Vector3(0f, 0f, -_boltKick * 0.045f);
            }
        }
    }
}
