declare module 'echarts' {
  export interface EChartsInstance {
    setOption(option: Record<string, unknown>): void;
    resize(): void;
    dispose(): void;
  }
  export function init(dom: HTMLElement): EChartsInstance;
}
