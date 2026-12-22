using Unity.Netcode;
using UnityEngine;

namespace MicroDriftAR.Vehicle
{
    /// <summary>
    /// Masaüstü AR ölçeğine uygun, arcade drift ve turbo destekli RC araba kontrolcüsü.
    /// Hem mobil dokunmatik butonlardan hem de PC testinde klavyeden (WASD) kontrol edilebilir.
    /// </summary>
    [RequireComponent(typeof(Rigidbody))]
    public class MicroCarController : NetworkBehaviour
    {
        [Header("Masaüstü AR Hız Ayarları (Metre/Saniye)")]
        [SerializeField] private float maxSpeed = 0.85f;
        [SerializeField] private float acceleration = 2.5f;
        [SerializeField] private float turnSpeed = 160f;
        [SerializeField] private float driftGrip = 0.92f;
        [SerializeField] private float normalGrip = 0.78f;
        [SerializeField] private float boostMultiplier = 1.5f;

        private Rigidbody _rb;
        private float _steerInput;
        private float _throttleInput;
        private bool _isDrifting;
        private float _boostTimer;
        private float _stunTimer;

        private void Awake()
        {
            _rb = GetComponent<Rigidbody>();
            _rb.interpolation = RigidbodyInterpolation.Interpolate;
        }

        private void Update()
        {
            if (!IsOwner) return;

            // PC Editör testi için klavye desteği (Mobil UI butonları SetInput ile çağrılır)
#if UNITY_EDITOR
            _throttleInput = Input.GetAxis("Vertical");
            _steerInput = Input.GetAxis("Horizontal");
            _isDrifting = Input.GetKey(KeyCode.Space);
#endif
        }

        private void FixedUpdate()
        {
            if (!IsOwner) return;

            if (_stunTimer > 0f)
            {
                _stunTimer -= Time.fixedDeltaTime;
                _rb.velocity *= 0.9f;
                return;
            }

            if (_boostTimer > 0f)
            {
                _boostTimer -= Time.fixedDeltaTime;
            }

            float currentMaxSpeed = _boostTimer > 0f ? maxSpeed * boostMultiplier : maxSpeed;

            // İleri/Geri hızlanma
            Vector3 forwardForce = transform.forward * (_throttleInput * acceleration);
            _rb.AddForce(forwardForce, ForceMode.Acceleration);

            // Hız limiti
            Vector3 flatVelocity = new Vector3(_rb.velocity.x, 0f, _rb.velocity.z);
            if (flatVelocity.magnitude > currentMaxSpeed)
            {
                flatVelocity = flatVelocity.normalized * currentMaxSpeed;
                _rb.velocity = new Vector3(flatVelocity.x, _rb.velocity.y, flatVelocity.z);
            }

            // Direksiyon dönüşü (sadece hareket ederken)
            if (flatVelocity.magnitude > 0.05f)
            {
                float direction = Vector3.Dot(transform.forward, flatVelocity) >= 0 ? 1f : -1f;
                float turnAmount = _steerInput * turnSpeed * (_isDrifting ? 1.35f : 1f) * direction * Time.fixedDeltaTime;
                Quaternion turnRotation = Quaternion.Euler(0f, turnAmount, 0f);
                _rb.MoveRotation(_rb.rotation * turnRotation);
            }

            // Drift / Yanal kayma kontrolü
            Vector3 forwardVel = transform.forward * Vector3.Dot(_rb.velocity, transform.forward);
            Vector3 rightVel = transform.right * Vector3.Dot(_rb.velocity, transform.right);
            float grip = _isDrifting ? driftGrip : normalGrip;
            _rb.velocity = forwardVel + rightVel * grip + Vector3.up * _rb.velocity.y;
        }

        // Mobil UI butonları için dışarıdan çağrılan metodlar
        public void SetSteerInput(float value) => _steerInput = Mathf.Clamp(value, -1f, 1f);
        public void SetThrottleInput(float value) => _throttleInput = Mathf.Clamp(value, -1f, 1f);
        public void SetDrift(bool drifting) => _isDrifting = drifting;

        public void ActivateBoost(float duration = 2.0f)
        {
            _boostTimer = duration;
        }

        [ClientRpc]
        public void ApplyHitStunClientRpc(float stunDuration, Vector3 knockbackForce)
        {
            if (!IsOwner) return;

            _stunTimer = stunDuration;
            _rb.AddForce(knockbackForce, ForceMode.Impulse);
        }
    }
}
