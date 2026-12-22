using MicroDriftAR.Vehicle;
using Unity.Netcode;
using UnityEngine;

namespace MicroDriftAR.Combat
{
    /// <summary>
    /// Ağ üzerinden senkronize ilerleyen plazma roketi.
    /// Rakip arabaya çarpınca sersemletme (stun) ve itme uygular.
    /// </summary>
    public class RocketProjectile : NetworkBehaviour
    {
        [SerializeField] private float speed = 1.8f;
        [SerializeField] private float lifeTime = 3.0f;
        [SerializeField] private float stunDuration = 1.2f;
        [SerializeField] private float knockbackStrength = 0.4f;

        private ulong _shooterClientId;
        private float _spawnTime;

        public void Initialize(ulong shooterClientId)
        {
            _shooterClientId = shooterClientId;
            _spawnTime = Time.time;
        }

        private void Update()
        {
            if (!IsServer) return;

            transform.position += transform.forward * (speed * Time.deltaTime);

            if (Time.time - _spawnTime >= lifeTime)
            {
                DespawnRocket();
            }
        }

        private void OnTriggerEnter(Collider other)
        {
            if (!IsServer) return;

            var car = other.GetComponentInParent<MicroCarController>();
            if (car != null && car.OwnerClientId != _shooterClientId)
            {
                Vector3 knockback = (other.transform.position - transform.position).normalized * knockbackStrength;
                knockback.y = 0.15f;

                car.ApplyHitStunClientRpc(stunDuration, knockback);
                DespawnRocket();
            }
        }

        private void DespawnRocket()
        {
            if (NetworkObject != null && NetworkObject.IsSpawned)
            {
                NetworkObject.Despawn(true);
            }
        }
    }
}
