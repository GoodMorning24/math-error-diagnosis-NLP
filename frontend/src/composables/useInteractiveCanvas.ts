import { ref, computed, onMounted, onUnmounted, type Ref } from 'vue';

interface Dimensions {
  width: number;
  height: number;
}

export function useInteractiveCanvas(
  viewportRef: Ref<HTMLElement | null>,
  contentDimensions: Ref<Dimensions>
) {
  // State
  const zoomLevel = ref(1);
  const panOffset = ref({ x: 0, y: 0 });
  const isPanning = ref(false);
  const isSpacePressed = ref(false);
  const startPanPos = ref({ x: 0, y: 0 });

  // Methods
  const handleWheel = (e: WheelEvent) => {
    if (!viewportRef.value) return;

    const rect = viewportRef.value.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Calculate cursor position in content coordinates (relative to origin)
    const contentX = (mouseX - panOffset.value.x) / zoomLevel.value;
    const contentY = (mouseY - panOffset.value.y) / zoomLevel.value;

    const delta = -e.deltaY;
    const factor = delta > 0 ? 1.1 : 0.9;
    let newZoom = zoomLevel.value * factor;

    // Clamp zoom (0.1x to 5x)
    newZoom = Math.min(Math.max(0.1, newZoom), 5);

    // Update pan to keep mouse over same content point
    const newPanX = mouseX - contentX * newZoom;
    const newPanY = mouseY - contentY * newZoom;

    zoomLevel.value = newZoom;
    panOffset.value = { x: newPanX, y: newPanY };
  };

  const startPan = (e: MouseEvent) => {
    // Middle click (button 1) or Space+Left (button 0)
    if (e.button === 1 || (isSpacePressed.value && e.button === 0)) {
      isPanning.value = true;
      startPanPos.value = {
        x: e.clientX - panOffset.value.x,
        y: e.clientY - panOffset.value.y,
      };
      e.preventDefault();
      return true; // Indicate pan started
    }
    return false;
  };

  const updatePan = (e: MouseEvent) => {
    if (isPanning.value) {
      panOffset.value = {
        x: e.clientX - startPanPos.value.x,
        y: e.clientY - startPanPos.value.y,
      };
    }
  };

  const endPan = () => {
    isPanning.value = false;
  };

  const zoomIn = () => {
    if (!viewportRef.value) return;
    const rect = viewportRef.value.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const contentX = (centerX - panOffset.value.x) / zoomLevel.value;
    const contentY = (centerY - panOffset.value.y) / zoomLevel.value;

    const newZoom = Math.min(zoomLevel.value * 1.2, 5);

    panOffset.value = {
      x: centerX - contentX * newZoom,
      y: centerY - contentY * newZoom,
    };
    zoomLevel.value = newZoom;
  };

  const zoomOut = () => {
    if (!viewportRef.value) return;
    const rect = viewportRef.value.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const contentX = (centerX - panOffset.value.x) / zoomLevel.value;
    const contentY = (centerY - panOffset.value.y) / zoomLevel.value;

    const newZoom = Math.max(zoomLevel.value / 1.2, 0.1);

    panOffset.value = {
      x: centerX - contentX * newZoom,
      y: centerY - contentY * newZoom,
    };
    zoomLevel.value = newZoom;
  };

  const resetZoom = () => {
    zoomLevel.value = 1;
    panOffset.value = { x: 0, y: 0 };
  };

  const fitToScreen = () => {
    if (!viewportRef.value || contentDimensions.value.width === 0) return;

    const rect = viewportRef.value.getBoundingClientRect();
    const scaleX = rect.width / contentDimensions.value.width;
    const scaleY = rect.height / contentDimensions.value.height;

    const newZoom = Math.min(scaleX, scaleY) * 0.95; // 5% margin
    zoomLevel.value = newZoom;

    // Center
    const scaledW = contentDimensions.value.width * newZoom;
    const scaledH = contentDimensions.value.height * newZoom;

    panOffset.value = {
      x: (rect.width - scaledW) / 2,
      y: (rect.height - scaledH) / 2,
    };
  };

  // Keyboard handlers
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space' && !e.repeat && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
      isSpacePressed.value = true;
      e.preventDefault(); // Prevent scroll
    }
  };

  const handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') {
      isSpacePressed.value = false;
      isPanning.value = false;
    }
  };

  // Lifecycle for global keyboard events
  onMounted(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
  });

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
  });

  // Computed Styles
  const transformStyle = computed(() => ({
    transform: `translate(${panOffset.value.x}px, ${panOffset.value.y}px) scale(${zoomLevel.value})`,
    width: `${contentDimensions.value.width}px`,
    height: `${contentDimensions.value.height}px`,
  }));

  const cursorStyle = computed(() => {
    if (isPanning.value) return 'grabbing';
    if (isSpacePressed.value) return 'grab';
    return 'default';
  });

  return {
    zoomLevel,
    panOffset,
    isPanning,
    isSpacePressed,
    handleWheel,
    startPan,
    updatePan,
    endPan,
    zoomIn,
    zoomOut,
    resetZoom,
    fitToScreen,
    transformStyle,
    cursorStyle,
  };
}
