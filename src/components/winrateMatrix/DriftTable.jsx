import { Fragment } from 'react'
import { deltaTone, formatDelta, shortWeekLabel, winRateTone } from '../../lib/winrateMatrixView'
import { StatsTable, ArchetypeCell } from './StatsTable'

const EMPTY = <span className="text-gray-400">—</span>

// A change header names its exact span on a second line, e.g. "Aug 23 - 29 → Sep 13 - 19".
function ChangeHeader({ title, from, to }) {
  return (
    <th className="py-2 px-3 text-right">
      <div className="whitespace-nowrap">{title}</div>
      <div className="font-normal normal-case tracking-normal whitespace-nowrap">{from} → {to}</div>
    </th>
  )
}

// One week of a row: win rate over games, and the % of the meta when the row has one.
function WeekCell({ cell }) {
  return (
    <td className="py-1.5 px-3 text-right whitespace-nowrap">
      {cell ? (
        <>
          <div className={`font-semibold ${winRateTone(cell.winRate)}`}>{cell.winRate.toFixed(1)}%</div>
          <div className="text-xs text-gray-400">
            {cell.games.toLocaleString()}{cell.metaShare != null && <> · {cell.metaShare.toFixed(1)}%</>}
          </div>
        </>
      ) : EMPTY}
    </td>
  )
}

// A change: the win-rate delta, with the meta-share delta under it when the row has one.
function DeltaCell({ winRateDelta, shareDelta }) {
  return (
    <td className="py-1.5 px-3 text-right whitespace-nowrap">
      {winRateDelta != null ? (
        <>
          <div className={`font-semibold ${deltaTone(winRateDelta)}`}>{formatDelta(winRateDelta, '%')}</div>
          {shareDelta != null && <div className="text-xs text-gray-400">{formatDelta(shareDelta, ' pts of meta')}</div>}
        </>
      ) : EMPTY}
    </td>
  )
}

// Rows of archetypeDrift() or archetypeMatchupDrift(): one column per week
// in `weeks` (the [{ week, stats }] fetched), then the change over the latest
// complete week and from the first week to it. `span` is completeWeekSpan(),
// which needs two complete weeks here. With `onFocus` the rows are
// clickable, and `renderFocus(row)` fills a row under the one whose key is
// `focusKey`.
export function DriftTable({ heading, weeks, span, rows, className, focusKey, onFocus, renderFocus }) {
  const { inProgressIndex, completeCount } = span
  const weekName = i => shortWeekLabel(weeks[i].week.label)
  const latest = weekName(completeCount - 1)
  return (
    <StatsTable
      className={className}
      head={<>
        <th className="py-2 px-3">{heading}</th>
        {weeks.map((w, i) => (
          <th key={w.week.startDate} className="py-2 px-3 text-right whitespace-nowrap">
            {weekName(i)}{i === inProgressIndex ? ' (so far)' : ''}
          </th>
        ))}
        <ChangeHeader title="Last week" from={weekName(completeCount - 2)} to={latest} />
        <ChangeHeader title="Overall" from={weekName(0)} to={latest} />
      </>}
    >
      {rows.map(row => (
        <Fragment key={row.key}>
          <tr
            onClick={onFocus && (() => onFocus(row.key))}
            className={onFocus
              ? `border-b border-gray-100 cursor-pointer hover:bg-gray-50 ${focusKey === row.key ? 'bg-gray-100' : ''}`
              : 'border-b border-gray-100'}
          >
            <ArchetypeCell colors={row.colors} name={row.archetypeName} strong={!!onFocus} />
            {row.cells.map((cell, i) => <WeekCell key={i} cell={cell} />)}
            <DeltaCell winRateDelta={row.weekWinRateDelta} shareDelta={row.weekMetaShareDelta} />
            <DeltaCell winRateDelta={row.winRateDelta} shareDelta={row.metaShareDelta} />
          </tr>
          {onFocus && focusKey === row.key && renderFocus(row)}
        </Fragment>
      ))}
    </StatsTable>
  )
}
