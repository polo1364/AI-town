import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** PWA：第一次存好可離線的檔案時說一聲；有新版本時問要不要重新整理（小鎮進度存在瀏覽器裡，重新整理不會不見）。 */
export function UpdatePrompt() {
  const { needRefresh: [needRefresh, setNeedRefresh], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW()
  useEffect(() => {
    if (!offlineReady) return
    const timer = window.setTimeout(() => setOfflineReady(false), 6000)
    return () => clearTimeout(timer)
  }, [offlineReady, setOfflineReady])
  if (!needRefresh && !offlineReady) return null
  return <div className="town-update-prompt" role="status">
    {needRefresh ? <>
      <span>晨光小鎮有新版本了</span>
      <button type="button" onClick={() => void updateServiceWorker(true)}>重新整理</button>
      <button type="button" className="town-update-later" onClick={() => setNeedRefresh(false)}>稍後</button>
    </> : <>
      <span>小鎮已經存好，沒有網路也能開</span>
      <button type="button" className="town-update-later" onClick={() => setOfflineReady(false)}>知道了</button>
    </>}
  </div>
}
