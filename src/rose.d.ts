export interface RoseBridge {
  invoke(method: string, args?: unknown): Promise<any>
  on(channel: string, cb: (data: any) => void): () => void
}

declare global {
  interface Window {
    rose?: RoseBridge
    __roseShot?: (page: string) => Promise<void>
    __roseShow?: (id: string) => void
    __rosePlace?: (place: unknown) => void
    __roseRail?: (open: boolean) => void
    __roseEyes?: (preview: boolean) => void
    __roseThread?: (turn: unknown) => void
    __roseWizard?: (step: number) => void
  }
}
