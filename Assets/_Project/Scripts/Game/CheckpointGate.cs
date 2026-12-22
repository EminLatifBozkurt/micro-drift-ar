using MicroDriftAR.Vehicle;
using Unity.Netcode;
using UnityEngine;

namespace MicroDriftAR.Game
{
    /// <summary>
    /// Masaya yerleştirilen AR Checkpoint kapısı.
    /// Araç içinden geçtiğinde RaceManager'a bildirir.
    /// </summary>
    [RequireComponent(typeof(Collider))]
    public class CheckpointGate : MonoBehaviour
    {
        [Tooltip("Pist sırasına göre 0, 1, 2, 3... olarak numaralandır.")]
        [SerializeField] private int checkpointIndex;

        private void OnTriggerEnter(Collider other)
        {
            if (NetworkManager.Singleton == null || !NetworkManager.Singleton.IsServer)
                return;

            var car = other.GetComponentInParent<MicroCarController>();
            if (car != null && RaceManager.Instance != null)
            {
                RaceManager.Instance.ReportCheckpointPassed(car.OwnerClientId, checkpointIndex);
            }
        }
    }
}
