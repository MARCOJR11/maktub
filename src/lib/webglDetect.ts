export interface WebGLCapabilities {
  available: boolean;
  isSoftwareGl: boolean;
}

/**
 * Probes WebGL2/WebGL1 availability and detects software renderers
 * (SwiftShader, llvmpipe, WARP) from the GPU renderer string so rendering cost
 * can be paced smoothly without altering scene content or particle counts.
 */
export function detectWebGL(): WebGLCapabilities {
  if (typeof document === 'undefined') {
    return { available: false, isSoftwareGl: false };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);

    if (!gl) {
      return { available: false, isSoftwareGl: false };
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { available: true, isSoftwareGl };
  } catch {
    return { available: false, isSoftwareGl: false };
  }
}
