using System;
using System.Threading.Tasks;
using Unity.Netcode;
using Unity.Netcode.Transports.UTP;
using Unity.Networking.Transport.Relay;
using Unity.Services.Authentication;
using Unity.Services.Core;
using Unity.Services.Relay;
using Unity.Services.Relay.Models;
using UnityEngine;

namespace MicroDriftAR.Network
{
    /// <summary>
    /// Unity Relay + Netcode for GameObjects kullanarak sunucu kiralamadan
    /// 6 haneli oda koduyla 2-4 oyuncuyu anında birbirine bağlar.
    /// </summary>
    public class LobbyRelayManager : MonoBehaviour
    {
        public static LobbyRelayManager Instance { get; private set; }

        [SerializeField] private int maxPlayers = 4;

        public string CurrentJoinCode { get; private set; }
        public event Action<string> OnRoomCreated;
        public event Action OnRoomJoined;
        public event Action<string> OnError;

        private bool _servicesInitialized;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        private async void Start()
        {
            await InitializeUnityServicesAsync();
        }

        private async Task InitializeUnityServicesAsync()
        {
            if (_servicesInitialized) return;

            try
            {
                await UnityServices.InitializeAsync();
                if (!AuthenticationService.Instance.IsSignedIn)
                {
                    await AuthenticationService.Instance.SignInAnonymouslyAsync();
                }
                _servicesInitialized = true;
                Debug.Log($"[LobbyRelay] Unity Services hazır. PlayerID: {AuthenticationService.Instance.PlayerId}");
            }
            catch (Exception ex)
            {
                Debug.LogError($"[LobbyRelay] Başlatma hatası: {ex.Message}");
                OnError?.Invoke(ex.Message);
            }
        }

        /// <summary>
        /// Host olarak oda kurar ve arkadaşlara verilecek 6 haneli kodu döndürür.
        /// </summary>
        public async Task<string> CreateRelayRoomAsync()
        {
            await InitializeUnityServicesAsync();

            try
            {
                Allocation allocation = await RelayService.Instance.CreateAllocationAsync(maxPlayers - 1);
                string joinCode = await RelayService.Instance.GetJoinCodeAsync(allocation.AllocationId);

                var transport = NetworkManager.Singleton.GetComponent<UnityTransport>();
                transport.SetRelayServerData(new RelayServerData(allocation, "dtls"));

                NetworkManager.Singleton.StartHost();
                CurrentJoinCode = joinCode;

                Debug.Log($"[LobbyRelay] Oda kuruldu! Kod: {joinCode}");
                OnRoomCreated?.Invoke(joinCode);
                return joinCode;
            }
            catch (Exception ex)
            {
                Debug.LogError($"[LobbyRelay] Oda kurma hatası: {ex.Message}");
                OnError?.Invoke(ex.Message);
                return null;
            }
        }

        /// <summary>
        /// 6 haneli oda koduyla mevcut AR yarış odasına katılır.
        /// </summary>
        public async Task<bool> JoinRelayRoomAsync(string joinCode)
        {
            await InitializeUnityServicesAsync();

            try
            {
                JoinAllocation joinAllocation = await RelayService.Instance.JoinAllocationAsync(joinCode.Trim().ToUpper());

                var transport = NetworkManager.Singleton.GetComponent<UnityTransport>();
                transport.SetRelayServerData(new RelayServerData(joinAllocation, "dtls"));

                NetworkManager.Singleton.StartClient();
                CurrentJoinCode = joinCode;

                Debug.Log($"[LobbyRelay] Odaya katılındı: {joinCode}");
                OnRoomJoined?.Invoke();
                return true;
            }
            catch (Exception ex)
            {
                Debug.LogError($"[LobbyRelay] Odaya katılma hatası: {ex.Message}");
                OnError?.Invoke(ex.Message);
                return false;
            }
        }
    }
}
