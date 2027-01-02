/** Texts of the 3D office. The language is the one chosen in Settings (src/i18n). */
import { useCallback } from 'react';
import { useLang, type Lang } from '../../i18n/index.ts';

const tr = {
  'state.available': 'Boşta', 'state.working': 'Çalışıyor', 'state.waiting': 'Onay bekliyor', 'state.done': 'Bitirdi', 'state.error': 'Engelli', 'state.disconnected': 'Çevrimdışı', 'state.unknown': 'Bilinmiyor',
  'app.camera.label': 'Kamera', 'app.camera.pan': 'Kaydır', 'app.camera.panUp': 'Yukarı', 'app.camera.panDown': 'Aşağı', 'app.camera.panLeft': 'Sola', 'app.camera.panRight': 'Sağa', 'app.camera.reset': 'Görünümü sıfırla',
  'app.camera.zoomIn': 'Yakınlaştır', 'app.camera.zoomOut': 'Uzaklaştır', 'app.camera.rotateLeft': 'Sola döndür', 'app.camera.rotateRight': 'Sağa döndür',
  'app.camera.follow': 'Seçili ajanı izle', 'app.camera.unfollow': 'İzlemeyi bırak', 'app.camera.followDisabled': 'İzlemek için bir ajan seçin',
  'app.floors.label': 'Katlar', 'app.floors.whole': 'Bina', 'app.floors.other': 'Diğer', 'app.floors.free': 'Boş kat {n}', 'app.floors.waiting': '{count} ajan sizi bekliyor',
  'app.building': 'Bina', 'app.building.on': 'Her departmanı ayrı katta göster', 'app.building.off': 'Tek kat görünümüne dön',
  'fp.you': 'SİZ', 'fp.enter': 'Ofise gir', 'fp.enter.title': 'Ofiste birinci şahıs olarak yürüyün', 'fp.agentView.banner': '{name} gözünden bakıyorsunuz',
  'fp.hint.back': 'geri dön', 'fp.hint.exit': 'çık', 'fp.hint.talk': 'görev ver / konuş', 'fp.hint.view': 'gözünden bak', 'fp.hint.clickToLook': 'Etrafa bakmak için ofise tıklayın',
  'fp.hint.walk': 'yürü', 'fp.hint.run': 'koş', 'fp.hint.jump': 'zıpla', 'fp.hint.first': 'birinci şahıs', 'fp.hint.third': 'üçüncü şahıs', 'fp.hint.look': 'bak', 'fp.key.space': 'Boşluk', 'fp.key.mouse': 'Fare',
  'fp.teleport': 'Kata git', 'fp.teleport.here': 'Buradasınız', 'fp.teleport.outside': 'Dışarı',
  'fp.monitor.title': 'canlı durum', 'fp.monitor.log': 'etkinlik', 'fp.monitor.task': 'Görev', 'fp.monitor.tool': 'Son araç', 'fp.monitor.model': 'Çalışma ortamı', 'fp.monitor.none': '—', 'fp.monitor.noLog': 'Bu oturumda henüz olay yok.', 'fp.monitor.stats': '{tools} araç çağrısı · {errors} hata',
  'board.title': 'GÖREVLER', 'board.live': 'canlı', 'board.queued': 'Kuyrukta', 'board.running': 'Çalışıyor', 'board.done': 'Bitti', 'board.failed': 'Başarısız', 'board.empty': 'Henüz görev yok',
  'chat.typing': 'yazıyor',
  'theme.office': 'Modern ofis', 'theme.castle': 'Kale', 'theme.space': 'Uzay istasyonu',
  'view.settings': 'Ofis ayarları', 'view.theme': 'Görünüm', 'view.quality': 'Kalite', 'quality.low': 'Düşük', 'quality.medium': 'Orta', 'quality.high': 'Yüksek', 'view.animations': 'Hareketler', 'view.labels': 'İsim etiketleri', 'view.rotate': 'Yavaşça döndür',
  'gl.noWebglTitle': '3D görünüm açılamadı', 'gl.noWebglBody': 'Tarayıcınız ya da ekran kartınız WebGL desteklemiyor. Ajanlarınız aşağıdaki listeden izlenebilir; sohbet ve görevler etkilenmez.',
  'gl.crashTitle': '3D ofis bir sorunla karşılaştı', 'gl.crashBody': 'Sahne çizilirken hata oluştu. Ajanlarınız çalışmaya devam ediyor.', 'gl.contextLostBody': 'Ekran kartı bağlantısı koptu (sürücü yeniden başlamış olabilir).', 'gl.retry': '3D görünümü yeniden yükle', 'gl.canvasLabel': 'Ajanlarınızın bulunduğu 3D ofis',
};
export type OfficeKey = keyof typeof tr;
const en: Record<OfficeKey, string> = {
  'state.available': 'Idle', 'state.working': 'Working', 'state.waiting': 'Needs approval', 'state.done': 'Done', 'state.error': 'Blocked', 'state.disconnected': 'Offline', 'state.unknown': 'Unknown',
  'app.camera.label': 'Camera', 'app.camera.pan': 'Pan', 'app.camera.panUp': 'Up', 'app.camera.panDown': 'Down', 'app.camera.panLeft': 'Left', 'app.camera.panRight': 'Right', 'app.camera.reset': 'Reset view',
  'app.camera.zoomIn': 'Zoom in', 'app.camera.zoomOut': 'Zoom out', 'app.camera.rotateLeft': 'Rotate left', 'app.camera.rotateRight': 'Rotate right',
  'app.camera.follow': 'Follow the selected agent', 'app.camera.unfollow': 'Stop following', 'app.camera.followDisabled': 'Select an agent to follow it',
  'app.floors.label': 'Floors', 'app.floors.whole': 'Building', 'app.floors.other': 'Other', 'app.floors.free': 'Empty floor {n}', 'app.floors.waiting': '{count} agents wait for you',
  'app.building': 'Building', 'app.building.on': 'Show every department on its own floor', 'app.building.off': 'Back to the single floor',
  'fp.you': 'YOU', 'fp.enter': 'Enter the office', 'fp.enter.title': 'Walk around the office in first person', 'fp.agentView.banner': 'You see through the eyes of {name}',
  'fp.hint.back': 'back', 'fp.hint.exit': 'leave', 'fp.hint.talk': 'give a task / talk', 'fp.hint.view': 'see as them', 'fp.hint.clickToLook': 'Click the office to look around',
  'fp.hint.walk': 'walk', 'fp.hint.run': 'run', 'fp.hint.jump': 'jump', 'fp.hint.first': 'first person', 'fp.hint.third': 'third person', 'fp.hint.look': 'look', 'fp.key.space': 'Space', 'fp.key.mouse': 'Mouse',
  'fp.teleport': 'Go to floor', 'fp.teleport.here': 'You are here', 'fp.teleport.outside': 'Outside',
  'fp.monitor.title': 'live state', 'fp.monitor.log': 'activity', 'fp.monitor.task': 'Task', 'fp.monitor.tool': 'Last tool', 'fp.monitor.model': 'Runtime', 'fp.monitor.none': '—', 'fp.monitor.noLog': 'No events in this session yet.', 'fp.monitor.stats': '{tools} tool calls · {errors} errors',
  'board.title': 'TASKS', 'board.live': 'live', 'board.queued': 'Queued', 'board.running': 'Running', 'board.done': 'Done', 'board.failed': 'Failed', 'board.empty': 'No tasks yet',
  'chat.typing': 'typing',
  'theme.office': 'Modern office', 'theme.castle': 'Castle', 'theme.space': 'Space station',
  'view.settings': 'Office settings', 'view.theme': 'Look', 'view.quality': 'Quality', 'quality.low': 'Low', 'quality.medium': 'Medium', 'quality.high': 'High', 'view.animations': 'Motion', 'view.labels': 'Name tags', 'view.rotate': 'Rotate slowly',
  'gl.noWebglTitle': '3D view unavailable', 'gl.noWebglBody': 'Your browser or graphics card does not support WebGL. Your agents are listed below; chat and tasks are not affected.',
  'gl.crashTitle': 'The 3D office hit a problem', 'gl.crashBody': 'Something failed while drawing the scene. Your agents keep working.', 'gl.contextLostBody': 'The graphics context was lost (the driver may have restarted).', 'gl.retry': 'Reload the 3D view', 'gl.canvasLabel': '3D office with your agents',
};
export const messages: Record<Lang, Record<OfficeKey, string>> = { tr, en };

export function translate(locale: Lang, key: string, params?: Record<string, string | number>): string {
  const raw = messages[locale][key as OfficeKey] ?? key;
  return params ? raw.replace(/\{(\w+)\}/g, (_, n: string) => (params[n] !== undefined ? String(params[n]) : `{${n}}`)) : raw;
}
export function useT() {
  const locale = useLang((s) => s.lang);
  return useCallback((key: string, params?: Record<string, string | number>) => translate(locale, key, params), [locale]);
}
export const useLocale = (): Lang => useLang((s) => s.lang);
