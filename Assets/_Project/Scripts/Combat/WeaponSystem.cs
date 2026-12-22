using Unity.Netcode;
using UnityEngine;

namespace MicroDriftAR.Combat
{
    /// <summary>
    /// Araçların silah (roket) ateşlemesini yönetir.
    /// İstemci ateş butonuna basınca ServerRpc ile roketi tüm oyunculara senkronize üretir.
    /// </summary>
    public class WeaponSystem : NetworkBehaviour
    {
        [SerializeField] private GameObject rocketPrefab;
        [SerializeField] private Transform firePoint;
        [SerializeField] private float fireCooldown = 1.5f;

        private float _lastFireTime;
        private int _ammoCount = 3;

        public int AmmoCount => _ammoCount;

        private void Update()
        {
            if (!IsOwner) return;

#if UNITY_EDITOR
            if (Input.GetKeyDown(KeyCode.F))
            {
                TryFireRocket();
            }
#endif
        }

        /// <summary>
        /// Mobil UI'daki "Ateş Et" butonuna bağlanır.
        /// </summary>
        public void TryFireRocket()
        {
            if (!IsOwner) return;
            if (_ammoCount <= 0 || Time.time - _lastFireTime < fireCooldown) return;

            _lastFireTime = Time.time;
            _ammoCount--;

            Vector3 spawnPos = firePoint != null ? firePoint.position : transform.position + transform.forward * 0.12f;
            FireRocketServerRpc(spawnPos, transform.rotation);
        }

        public void AddAmmo(int amount = 1)
        {
            _ammoCount = Mathf.Min(_ammoCount + amount, 3);
        }

        [ServerRpc]
        private void FireRocketServerRpc(Vector3 position, Quaternion rotation, ServerRpcParams rpcParams = default)
        {
            if (rocketPrefab == null) return;

            GameObject rocketObj = Instantiate(rocketPrefab, position, rotation);
            var netObj = rocketObj.GetComponent<NetworkObject>();
            var projectile = rocketObj.GetComponent<RocketProjectile>();

            if (projectile != null)
            {
                projectile.Initialize(rpcParams.Receive.SenderClientId);
            }

            netObj.Spawn(true);
        }
    }
}
