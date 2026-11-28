'use client'

import { FileAttention, Z } from '@/lib/agent-types'
import { COLORS } from '@/lib/colors'
import { formatTokens } from '@/lib/utils'
import { PanelHeader, ProgressBar, SlidingPanel } from './shared-ui'
import { useIsMobile } from '@/hooks/use-is-mobile'

interface FileAttentionPanelProps {
  visible: boolean
  fileAttention: Map<string, FileAttention>
  onClose: () => void
  onOpenFile?: (filePath: string) => void
}

export function FileAttentionPanel({ visible, fileAttention, onClose, onOpenFile }: FileAttentionPanelProps) {
  const isMobile = useIsMobile()
  if (!visible) return null

  const files = Array.from(fileAttention.values())
    .sort((a, b) => b.totalTokens - a.totalTokens)

  const maxTokens = Math.max(...files.map(f => f.totalTokens), 1)

  return (
    <SlidingPanel
      visible={visible}
      position={{ top: 'var(--af-feed-top)', right: 'var(--af-right)' }}
      zIndex={Z.sidePanel}
      mobileZIndex={Z.sheet}
      width={260}
      label="File attention"
      onDismiss={onClose}
      // Mobile: sheet below the top bar (hamburger stays reachable), backdrop taps close it
      mobilePosition={{ top: 'var(--af-sheet-top)', left: 0, right: 0, bottom: 0 }}
      mobileWidth="100%"
    >
      <div className={`glass-card relative ${isMobile ? 'af-sheet' : ''}`} style={isMobile ? { height: '100%', display: 'flex', flexDirection: 'column', borderRadius: '12px 12px 0 0' } : undefined}>
        <PanelHeader onClose={onClose}>
          <span className="text-[length:var(--af-fs-title)] font-mono tracking-wider" style={{ color: COLORS.textPrimary }}>
            FILE ATTENTION
          </span>
        </PanelHeader>

        {/* File list */}
        <div className="space-y-1 overflow-y-auto overscroll-contain min-h-0" style={{ maxHeight: isMobile ? undefined : 300, flex: isMobile ? 1 : undefined }}>
          {files.length === 0 && (
            <div className="text-[length:var(--af-fs-body)] font-mono py-2 text-center" style={{ color: COLORS.textMuted }}>
              No files accessed yet
            </div>
          )}
          {files.map((file) => {
            const heatRatio = file.totalTokens / maxTokens
            const heatColor = heatRatio > 0.7 ? COLORS.heatHot :
              heatRatio > 0.4 ? COLORS.tool :
                COLORS.holoBase
            const canOpen = onOpenFile && file.path.startsWith('/')

            return (
              <div
                key={file.path}
                className={`rounded px-2 py-1.5 transition-colors ${canOpen ? 'hover:brightness-125' : ''}`}
                style={{
                  background: COLORS.cardBg,
                  border: `1px solid ${canOpen ? heatColor + '30' : heatColor + '15'}`,
                  cursor: canOpen ? 'pointer' : undefined,
                }}
                onClick={canOpen ? () => onOpenFile(file.path) : undefined}
                title={file.path}
              >
                {/* Filename */}
                <div className="flex items-center justify-between gap-2">
                  {/* Start-ellipsis keeps the filename end visible; full path is in the title tooltip */}
                  <span
                    className="text-[length:var(--af-fs-body)] font-mono truncate"
                    style={{ color: heatColor, flex: 1, minWidth: 0, direction: 'rtl', textAlign: 'left' }}
                  >
                    <span style={{ unicodeBidi: 'plaintext' }}>{file.path}</span>
                  </span>
                  <span className="text-[length:var(--af-fs-meta)] font-mono shrink-0" style={{ color: COLORS.textMuted }}>
                    {file.totalTokens > 0 ? formatTokens(file.totalTokens) : '—'}
                  </span>
                </div>

                <div className="mt-1">
                  <ProgressBar percent={heatRatio * 100} color={heatColor} trackColor={COLORS.holoBg05} />
                </div>

                {/* Stats row */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1">
                  {file.reads > 0 && (
                    <span className="text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.panelReadsText }}>
                      {file.reads} read{file.reads > 1 ? 's' : ''}
                    </span>
                  )}
                  {file.edits > 0 && (
                    <span className="text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.panelEditsText }}>
                      {file.edits} edit{file.edits > 1 ? 's' : ''}
                    </span>
                  )}
                  {file.agents.length > 0 && (
                    <span className="text-[length:var(--af-fs-meta)] font-mono" style={{ color: COLORS.textMuted }}
                      title={file.agents.join(', ')}
                    >
                      {file.agents.length} agent{file.agents.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Summary */}
        {files.length > 0 && (
          <div className="mt-2 pt-2 flex justify-between gap-2 text-[length:var(--af-fs-meta)] font-mono" style={{
            borderTop: `1px solid ${COLORS.holoBorder08}`,
            color: COLORS.textMuted,
          }}>
            <span className="shrink-0">{files.length} files</span>
            <span className="min-w-0 truncate">{formatTokens(files.reduce((s, f) => s + f.totalTokens, 0))} tokens in file reads</span>
          </div>
        )}
      </div>
    </SlidingPanel>
  )
}
