using UnityEngine;

namespace NoorWar.Weapons.Audio
{
    public class WeaponAudioManager : MonoBehaviour
    {
        public static WeaponAudioManager Instance { get; private set; }

        [SerializeField] private AudioSource uiAudioSource;
        [SerializeField] private AudioSource spatialPoolPrefab;
        [SerializeField] [Range(0f, 1f)] private float masterVolume = 0.85f;

        private bool _muted;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        public void SetMuted(bool muted)
        {
            _muted = muted;
            if (uiAudioSource != null) uiAudioSource.mute = muted;
        }

        public void PlayOneShot(AudioClip clip, float volumeScale = 1f)
        {
            if (_muted || clip == null || uiAudioSource == null) return;
            uiAudioSource.pitch = Random.Range(0.96f, 1.04f);
            uiAudioSource.PlayOneShot(clip, masterVolume * volumeScale);
        }

        public void PlaySpatial(AudioClip clip, Vector3 worldPos, float volumeScale = 1f)
        {
            if (_muted || clip == null) return;
            if (spatialPoolPrefab != null)
            {
                AudioSource src = Instantiate(spatialPoolPrefab, worldPos, Quaternion.identity);
                src.clip = clip;
                src.volume = masterVolume * volumeScale;
                src.pitch = Random.Range(0.94f, 1.06f);
                src.Play();
                Destroy(src.gameObject, clip.length + 0.1f);
            }
            else
            {
                AudioSource.PlayClipAtPoint(clip, worldPos, masterVolume * volumeScale);
            }
        }
    }
}
