import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('rose', {
  invoke(method: string, args?: unknown) {
    return ipcRenderer.invoke('rose:invoke', method, args)
  },
  on(channel: string, cb: (data: unknown) => void) {
    const listener = (_event: unknown, data: unknown) => cb(data)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  },
})
