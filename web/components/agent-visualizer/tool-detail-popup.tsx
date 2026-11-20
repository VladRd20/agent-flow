'use client'

import { POPUP } from '@/lib/agent-types'
import { COLORS } from '@/lib/colors'
import { ToolContentRenderer } from './tool-content-renderer'
import { PanelHeader, DetailPopup } from './shared-ui'
import { dimToward } from '@/lib/dim-color'

interface ToolDetailPopupProps {
  tool: {
    id: string
    toolName: string
    state: 'running' | 'complete' | 'error'
    args: string
    result?: string
    tokenCost?: number
    inputData?: Record<string, unknown>
  }
  position: { x: number; y: number }
  onClose: () => void
}

export function ToolDetailPopup({ tool, position, onClose }: ToolDetailPopupProps) {
  const stateColor = tool.state === 'running' ? COLORS.tool_calling : COLORS.complete

  return (
    <DetailPopup position={position} width={POPUP.tool.width} estimatedHeight={POPUP.tool.estimatedHeight} onClose={onClose}>
      <PanelHeader onClose={onClose}>
        <span className="text-[length:var(--af-fs-meta)]" style={{ color: stateColor }}>
          {tool.state === 'running' ? '⚙' : '✓'}
        </span>
        <span className="text-[length:var(--af-fs-body)] font-mono font-semibold" style={{ color: COLORS.tool_calling }}>
          {tool.toolName}
        </span>
        <span className="text-[length:var(--af-fs-meta)] font-mono capitalize" style={{ color: dimToward(stateColor, 0.6) }}>
          {tool.state}
        </span>
      </PanelHeader>

      {/* Rich content */}
      {tool.inputData ? (
        <ToolContentRenderer
          toolName={tool.toolName}
          inputData={tool.inputData}
          args={tool.args}
          compact={false}
        />
      ) : (
        <div className="text-[length:var(--af-fs-body)] font-mono" style={{ color: COLORS.toolArgsText }}>
          {tool.args}
        </div>
      )}

      {/* Result */}
      {tool.result && (
        <div
          className="mt-2 rounded px-2 py-1 text-[length:var(--af-fs-body)] font-mono"
          style={{
            background: COLORS.resultBg,
            border: `1px solid ${COLORS.resultBorder}`,
            color: COLORS.toolResultOk,
          }}
        >
          <span className="mr-1" style={{ color: COLORS.textMuted }}>Result:</span>
          {tool.result}
        </div>
      )}

      {/* Token cost */}
      {tool.tokenCost != null && tool.tokenCost > 0 && (
        <div className="mt-1.5 text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.textMuted }}>
          {tool.tokenCost} tokens
        </div>
      )}
    </DetailPopup>
  )
}
