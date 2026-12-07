// Pusat Pengaturan Alamat Server Prelovia (Web & APK Android)
// Biarkan kosong ('') saat dijalankan di browser komputer/hosting web.
// Nanti saat dibungkus menjadi APK, isi dengan URL server online kamu.
window.PRELOVIA_API_URL = '';

function getPreloviaApiBase() {
    if (window.PRELOVIA_API_URL) return window.PRELOVIA_API_URL;
    if (window.location.protocol.startsWith('http') && window.location.port !== '5500') {
        return '';
    }
    return 'http://localhost:3000';
}