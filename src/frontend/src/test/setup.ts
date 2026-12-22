// jsdom lacks ResizeObserver, which Vuetify's layout components need.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

globalThis.ResizeObserver ??= ResizeObserverStub

// jsdom also lacks visualViewport, which Vuetify reads to position overlays such as dialogs.
globalThis.visualViewport ??= new EventTarget() as VisualViewport
