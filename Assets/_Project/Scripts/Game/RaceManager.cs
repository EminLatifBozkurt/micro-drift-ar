using System.Collections.Generic;
using Unity.Netcode;
using UnityEngine;

namespace MicroDriftAR.Game
{
    /// <summary>
    /// Çok oyunculu yarışın tur sayısını, checkpoint sırasını ve kazananını yönetir.
    /// </summary>
    public class RaceManager : NetworkBehaviour
    {
        public static RaceManager Instance { get; private set; }

        [SerializeField] private int totalLaps = 3;
        [SerializeField] private int totalCheckpoints = 4;

        private readonly Dictionary<ulong, int> _playerLaps = new Dictionary<ulong, int>();
        private readonly Dictionary<ulong, int> _playerNextCheckpoint = new Dictionary<ulong, int>();
        private bool _raceFinished;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        public void ReportCheckpointPassed(ulong clientId, int checkpointIndex)
        {
            if (!IsServer || _raceFinished) return;

            if (!_playerNextCheckpoint.ContainsKey(clientId))
            {
                _playerNextCheckpoint[clientId] = 0;
                _playerLaps[clientId] = 1;
            }

            if (checkpointIndex == _playerNextCheckpoint[clientId])
            {
                _playerNextCheckpoint[clientId]++;

                if (_playerNextCheckpoint[clientId] >= totalCheckpoints)
                {
                    _playerNextCheckpoint[clientId] = 0;
                    _playerLaps[clientId]++;

                    Debug.Log($"[RaceManager] Oyuncu {clientId} -> Tur {_playerLaps[clientId]}/{totalLaps}");

                    if (_playerLaps[clientId] > totalLaps)
                    {
                        _raceFinished = true;
                        AnnounceWinnerClientRpc(clientId);
                    }
                }
            }
        }

        [ClientRpc]
        private void AnnounceWinnerClientRpc(ulong winnerClientId)
        {
            Debug.Log($"[RaceManager] YARIŞ BİTTİ! Kazanan Oyuncu ID: {winnerClientId}");
            // Burada kazanan UI paneli açılabilir.
        }
    }
}
