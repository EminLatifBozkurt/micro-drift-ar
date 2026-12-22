using UnityEngine;
using UnityEngine.XR.ARFoundation;
using UnityEngine.XR.ARSubsystems;

namespace MicroDriftAR.AR
{
    /// <summary>
    /// Masanın ortasındaki referans görselini (QR / Logo) tanır ve
    /// tüm AR oyun dünyasını bu noktanın (0,0,0) merkezine hizalar.
    /// Böylece iki telefon aynı masada milimetrik aynı koordinatı görür.
    /// </summary>
    [RequireComponent(typeof(ARTrackedImageManager))]
    public class SharedSpaceAnchor : MonoBehaviour
    {
        [Header("Ortak Oyun Alanı Kök Objesi")]
        [Tooltip("Tüm pist, checkpoint ve arabaların altında toplanacağı boş obje.")]
        [SerializeField] private Transform arenaRoot;

        [SerializeField] private bool lockAfterFirstDetection = true;

        private ARTrackedImageManager _trackedImageManager;
        private bool _isAligned;

        public bool IsAligned => _isAligned;

        private void Awake()
        {
            _trackedImageManager = GetComponent<ARTrackedImageManager>();
        }

        private void OnEnable()
        {
            _trackedImageManager.trackedImagesChanged += OnTrackedImagesChanged;
        }

        private void OnDisable()
        {
            _trackedImageManager.trackedImagesChanged -= OnTrackedImagesChanged;
        }

        private void OnTrackedImagesChanged(ARTrackedImagesChangedEventArgs eventArgs)
        {
            if (_isAligned && lockAfterFirstDetection)
                return;

            foreach (var trackedImage in eventArgs.added)
            {
                AlignArenaToImage(trackedImage);
            }

            foreach (var trackedImage in eventArgs.updated)
            {
                if (trackedImage.trackingState == TrackingState.Tracking)
                {
                    AlignArenaToImage(trackedImage);
                }
            }
        }

        private void AlignArenaToImage(ARTrackedImage trackedImage)
        {
            if (arenaRoot == null) return;

            arenaRoot.position = trackedImage.transform.position;

            // Sadece Y ekseni dönüşünü al (masa eğik algılanırsa arabalar devrilmesin)
            Vector3 euler = trackedImage.transform.rotation.eulerAngles;
            arenaRoot.rotation = Quaternion.Euler(0f, euler.y, 0f);

            _isAligned = true;
            Debug.Log($"[SharedSpaceAnchor] Ortak AR alanı kilitlendi: {arenaRoot.position}");
        }

        /// <summary>
        /// Kullanıcı "Alanı Yeniden Kalibre Et" butonuna basarsa kilidi açar.
        /// </summary>
        public void ResetAlignment()
        {
            _isAligned = false;
            Debug.Log("[SharedSpaceAnchor] Kalibrasyon sıfırlandı, referans kartını tekrar tarayın.");
        }
    }
}
