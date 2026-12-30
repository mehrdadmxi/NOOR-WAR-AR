using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace NoorWar.Weapons.Optimization
{
    public class ObjectPoolManager : MonoBehaviour
    {
        public static ObjectPoolManager Instance { get; private set; }

        private readonly Dictionary<int, Queue<GameObject>> _pools = new Dictionary<int, Queue<GameObject>>();

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        public GameObject Spawn(GameObject prefab, Vector3 position, Quaternion rotation, float autoReleaseSeconds = 0f)
        {
            if (prefab == null) return null;
            int key = prefab.GetInstanceID();

            if (!_pools.TryGetValue(key, out Queue<GameObject> queue))
            {
                queue = new Queue<GameObject>();
                _pools[key] = queue;
            }

            GameObject obj = queue.Count > 0 ? queue.Dequeue() : Instantiate(prefab);
            obj.transform.SetPositionAndRotation(position, rotation);
            obj.SetActive(true);

            if (autoReleaseSeconds > 0f)
            {
                StartCoroutine(ReleaseAfterDelay(key, obj, autoReleaseSeconds));
            }

            return obj;
        }

        private IEnumerator ReleaseAfterDelay(int key, GameObject obj, float delay)
        {
            yield return new WaitForSeconds(delay);
            if (obj != null)
            {
                obj.SetActive(false);
                if (!_pools.TryGetValue(key, out Queue<GameObject> queue))
                {
                    queue = new Queue<GameObject>();
                    _pools[key] = queue;
                }
                queue.Enqueue(obj);
            }
        }
    }
}
