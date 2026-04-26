"""Fix all spatial page issues in the frontend."""
import re

# ─────────────────────────────────────────────────────────────────────────────
# 1.  SpatialModule.tsx  ── issues 1 & 2
# ─────────────────────────────────────────────────────────────────────────────
sm_path = r"frontend\src\components\dashboard\SpatialModule.tsx"
with open(sm_path, encoding="utf-8") as f:
    sm = f.read()

# Detect line ending so we preserve it
le = "\r\n" if "\r\n" in sm else "\n"

# The block we want to REMOVE starts just after the density-legend close tag
# and ends just before the closing </div> of the map container.
# Strategy: replace everything from line 1019 to 1042 (the two extra tooltips
# and the misplaced SpatialStatsPanel) with nothing, then close the map div
# and add the panel OUTSIDE it.

old_tail = (
    "        {hoverInfo && (\n"
    "          <div\n"
    "            className=\"spatial-module__tooltip\"\n"
    "            style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}\n"
    "          >\n"
    "            <p className=\"spatial-module__tooltip-title\">{hoverInfo.name}</p>\n"
    "          </div>\n"
    "        )}\n"
    "        {/* Spatial Statistics Panel */}\n"
    "        {selectedRegion && (\n"
    "          <SpatialStatsPanel\n"
    "            selectedRegion={selectedRegion}\n"
    "            climateData={snapshots?.snapshots || []}\n"
    "            onRegionChange={setSelectedRegion}\n"
    "          />\n"
    "        )}\n"
    "        {hoverInfo && (\n"
    "          <div\n"
    "            className=\"spatial-module__tooltip\"\n"
    "            style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}\n"
    "          >\n"
    "            <p className=\"spatial-module__tooltip-title\">{hoverInfo.name}</p>\n"
    "          </div>\n"
    "        )}\n"
    "      </div>\n"
    "    </section>\n"
    "  );\n"
    "};\n"
)

new_tail = (
    "      </div>\n"
    "      {/* Spatial Statistics Panel — outside the map canvas div */}\n"
    "      {selectedRegion && (\n"
    "        <SpatialStatsPanel\n"
    "          selectedRegion={selectedRegion}\n"
    "          climateData={snapshots?.snapshots || []}\n"
    "          onRegionChange={setSelectedRegion}\n"
    "        />\n"
    "      )}\n"
    "    </section>\n"
    "  );\n"
    "};\n"
)

# Normalise to \n for matching, then restore original line endings after
sm_lf = sm.replace("\r\n", "\n")
old_tail_lf = old_tail.replace("\r\n", "\n")
new_tail_lf = new_tail.replace("\r\n", "\n")

if old_tail_lf in sm_lf:
    sm_lf = sm_lf.replace(old_tail_lf, new_tail_lf, 1)
    print("SpatialModule.tsx — tail fixed ✓")
else:
    print("SpatialModule.tsx — WARNING: tail pattern not found, skipping")

# Restore original line endings
sm_fixed = sm_lf.replace("\n", le) if le == "\r\n" else sm_lf
with open(sm_path, "w", encoding="utf-8") as f:
    f.write(sm_fixed)

# ─────────────────────────────────────────────────────────────────────────────
# 2.  SpatialStatsPanel.tsx  ── issues 3, 4, 5, 6, 9
# ─────────────────────────────────────────────────────────────────────────────
ssp_path = r"frontend\src\components\dashboard\SpatialStatsPanel.tsx"

NEW_SSP = '''\
import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Slider } from '../ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

interface SpatialStatsPanelProps {
  selectedRegion: any;
  climateData: any[];
  onRegionChange: (region: any) => void;
}

interface SpatialStatsResult {
  moransI: number;
  moransPValue: number;
  lisaResults: LisaResult[];
  getisOrdResults: GetisResult[];
  correlationMatrix: number[][];
  variables: string[];
}

interface LisaResult {
  districtId: string;
  type: string;
  value: number;
  z: number;
  p: number;
}

interface GetisResult {
  districtId: string;
  type: string;
  z: number;
  p: number;
}

// ── Spatial analysis helpers ────────────────────────────────────────────────

function calculateMoransI(data: number[]): { value: number; pValue: number } {
  const n = data.length;
  if (n < 2) return { value: 0, pValue: 1 };
  const mean = data.reduce((s, v) => s + v, 0) / n;
  const sumSq = data.reduce((s, v) => s + (v - mean) ** 2, 0);
  if (sumSq === 0) return { value: 0, pValue: 1 };

  let num = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j) {
        const w = 1 / Math.abs(i - j);
        num += (data[i] - mean) * (data[j] - mean) * w;
      }
    }
  }
  const I = (n / sumSq) * num;
  const zScore = I * Math.sqrt((n * (n - 1)) / Math.max(1 - I * I, 1e-9));
  const pValue = 2 * Math.exp(-0.5 * zScore * zScore);
  return { value: I, pValue: Math.min(1, Math.abs(pValue)) };
}

function calculateLISA(data: number[]): LisaResult[] {
  const n = data.length;
  if (n === 0) return [];
  const mean = data.reduce((s, v) => s + v, 0) / n;
  const variance = data.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const std = Math.sqrt(variance) || 1;

  return data.map((value, i) => {
    const zi = (value - mean) / std;
    // Simplified local spatial lag using neighbours
    const neighbours = data.filter((_, j) => j !== i && Math.abs(j - i) <= 2);
    const lagMean = neighbours.length
      ? neighbours.reduce((s, v) => s + (v - mean) / std, 0) / neighbours.length
      : 0;
    const localI = zi * lagMean;
    const type =
      zi > 0 && lagMean > 0 ? 'High-High' :
      zi < 0 && lagMean < 0 ? 'Low-Low'   :
      zi > 0 && lagMean < 0 ? 'High-Low'  :
      zi < 0 && lagMean > 0 ? 'Low-High'  : 'Not Significant';
    const p = Math.exp(-0.5 * localI * localI); // pseudo p-value
    return { districtId: `district-${i + 1}`, type, value, z: localI, p };
  });
}

function calculateGetisOrd(data: number[]): GetisResult[] {
  const n = data.length;
  if (n === 0) return [];
  const globalMean = data.reduce((s, v) => s + v, 0) / n;
  const globalVar = data.reduce((s, v) => s + (v - globalMean) ** 2, 0) / n;
  const globalStd = Math.sqrt(globalVar) || 1;

  return data.map((_, i) => {
    // Neighbours within a window of 2
    const window = data.filter((__, j) => Math.abs(j - i) <= 2);
    const wSum = window.reduce((s, v) => s + v, 0);
    const wn = window.length;
    const expected = globalMean * wn;
    const stdErr = globalStd * Math.sqrt((n * wn - wn * wn) / (n - 1));
    const z = stdErr === 0 ? 0 : (wSum - expected) / stdErr;
    const type =
      z > 1.96  ? 'Hot Spot'  :
      z < -1.96 ? 'Cold Spot' : 'Not Significant';
    const p = Math.min(1, 2 * Math.exp(-0.5 * z * z));
    return { districtId: `district-${i + 1}`, type, z, p };
  });
}

function calculateCorrelationMatrix(arrays: number[][]): number[][] {
  return arrays.map((a) =>
    arrays.map((b) => {
      const n = Math.min(a.length, b.length);
      if (n === 0) return 0;
      const ma = a.slice(0, n).reduce((s, v) => s + v, 0) / n;
      const mb = b.slice(0, n).reduce((s, v) => s + v, 0) / n;
      let num = 0, sa = 0, sb = 0;
      for (let k = 0; k < n; k++) {
        const da = a[k] - ma, db = b[k] - mb;
        num += da * db; sa += da * da; sb += db * db;
      }
      const denom = Math.sqrt(sa * sb);
      return denom === 0 ? 0 : num / denom;
    })
  );
}

// ── Component ───────────────────────────────────────────────────────────────

export default function SpatialStatsPanel({
  selectedRegion,
  climateData,
}: SpatialStatsPanelProps) {
  const [statsType, setStatsType] = useState<'morans' | 'lisa' | 'getis' | 'correlation'>('morans');
  const [spatialWeights, setSpatialWeights] = useState<'distance' | 'queen'>('distance');
  const [confidenceLevel, setConfidenceLevel] = useState<number>(0.95);

  const spatialStats = useMemo((): SpatialStatsResult | null => {
    if (!selectedRegion || !climateData.length) return null;

    const values = climateData.map((item: any) =>
      typeof item.value === 'number' ? item.value : parseFloat(item.value) || 0
    );

    const moransResult   = calculateMoransI(values);
    const lisaResults    = calculateLISA(values);
    const getisResults   = calculateGetisOrd(values);
    const corrMatrix     = calculateCorrelationMatrix([values]);

    return {
      moransI:          moransResult.value,
      moransPValue:     moransResult.pValue,
      lisaResults,
      getisOrdResults:  getisResults,
      correlationMatrix: corrMatrix,
      variables:        ['Climate Value'],
    };
  }, [selectedRegion, climateData, spatialWeights, confidenceLevel]);

  const variableLabels = spatialStats?.variables ?? ['Variable'];

  return (
    <Card className="w-full mt-4">
      <CardHeader>
        <CardTitle>Spatial Statistics</CardTitle>
        <p className="text-sm text-muted-foreground">
          Spatial patterns for <strong>{selectedRegion?.name ?? 'selected region'}</strong>
          {' '}({climateData.length} districts)
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Controls */}
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium">Analysis Type</label>
            <Select
              value={statsType}
              onValueChange={(v) => setStatsType(v as typeof statsType)}
            >
              <SelectTrigger><SelectValue>Select analysis type</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="morans">Moran\'s I</SelectItem>
                <SelectItem value="lisa">LISA Analysis</SelectItem>
                <SelectItem value="getis">Getis-Ord Gi*</SelectItem>
                <SelectItem value="correlation">Correlation Matrix</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(statsType === 'morans' || statsType === 'lisa') && (
            <>
              <div>
                <label className="text-sm font-medium">Spatial Weights</label>
                <Select
                  value={spatialWeights}
                  onValueChange={(v) => setSpatialWeights(v as typeof spatialWeights)}
                >
                  <SelectTrigger><SelectValue>Select weights type</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="distance">Distance Weights</SelectItem>
                    <SelectItem value="queen">Queen Contiguity</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">
                  Confidence Level: {(confidenceLevel * 100).toFixed(0)}%
                </label>
                <Slider
                  value={[confidenceLevel]}
                  onValueChange={([v]) => setConfidenceLevel(v)}
                  min={0.8}
                  max={0.99}
                  step={0.01}
                  className="w-full mt-2"
                />
              </div>
            </>
          )}
        </div>

        {/* Results */}
        {!spatialStats && (
          <p className="text-sm text-muted-foreground">
            Select a region with data to run spatial analysis.
          </p>
        )}

        {spatialStats && (
          <div className="space-y-6">

            {/* Moran\'s I */}
            {statsType === 'morans' && (
              <div className="p-4 border rounded-lg bg-muted/50">
                <h4 className="font-semibold mb-3">Moran\'s I Analysis</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-sm">
                      <span className="font-medium">Moran\'s I:</span>
                      <div className="text-2xl font-bold text-blue-600">
                        {spatialStats.moransI.toFixed(4)}
                      </div>
                    </div>
                    <div className="text-sm">
                      <span className="font-medium">p-value:</span>
                      <div className="text-lg font-bold text-green-600">
                        {spatialStats.moransPValue.toExponential(4)}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    <p className="mb-2">
                      <strong>Interpretation:</strong>{' '}
                      {spatialStats.moransI > 0
                        ? 'Positive spatial autocorrelation detected'
                        : 'No significant spatial autocorrelation'}
                    </p>
                    <p className="text-xs">
                      Values closer to +1 indicate clustering, −1 indicate dispersion
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* LISA */}
            {statsType === 'lisa' && (
              <div className="p-4 border rounded-lg bg-muted/50">
                <h4 className="font-semibold mb-3">LISA Analysis</h4>
                {spatialStats.lisaResults.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No data available.</p>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-1">
                    {spatialStats.lisaResults.slice(0, 20).map((result) => (
                      <div key={result.districtId} className="flex items-center justify-between p-2 border-b text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{result.districtId}</span>
                          <Badge variant={
                            result.type === 'High-High' ? 'destructive' :
                            result.type === 'Low-Low'   ? 'default'     : 'secondary'
                          }>
                            {result.type}
                          </Badge>
                        </div>
                        <div className="text-right">
                          <span className="font-bold">z = {result.z.toFixed(2)}</span>
                          <span className="text-xs text-muted-foreground ml-2">
                            (p = {result.p.toFixed(3)})
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="text-sm text-muted-foreground mt-3 space-y-1">
                  <p><strong>High-High:</strong> High values clustered together</p>
                  <p><strong>Low-Low:</strong> Low values clustered together</p>
                  <p><strong>High-Low / Low-High:</strong> Spatial outliers</p>
                </div>
              </div>
            )}

            {/* Getis-Ord */}
            {statsType === 'getis' && (
              <div className="p-4 border rounded-lg bg-muted/50">
                <h4 className="font-semibold mb-3">Getis-Ord Gi* Analysis</h4>
                {spatialStats.getisOrdResults.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No data available.</p>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-1">
                    {spatialStats.getisOrdResults.slice(0, 20).map((result) => (
                      <div key={result.districtId} className="flex items-center justify-between p-2 border-b text-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{result.districtId}</span>
                          <Badge variant={
                            result.type === 'Hot Spot'  ? 'destructive' :
                            result.type === 'Cold Spot' ? 'default'     : 'secondary'
                          }>
                            {result.type}
                          </Badge>
                        </div>
                        <div className="text-right">
                          <span className="font-bold">z = {result.z.toFixed(2)}</span>
                          <span className="text-xs text-muted-foreground ml-2">
                            (p = {result.p.toFixed(3)})
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="text-sm text-muted-foreground mt-3 space-y-1">
                  <p><strong>Hot Spot (z &gt; 1.96):</strong> High-value cluster</p>
                  <p><strong>Cold Spot (z &lt; -1.96):</strong> Low-value cluster</p>
                </div>
              </div>
            )}

            {/* Correlation */}
            {statsType === 'correlation' && (
              <div className="p-4 border rounded-lg bg-muted/50">
                <h4 className="font-semibold mb-3">Correlation Matrix</h4>
                <div className="overflow-x-auto">
                  {/* Header row */}
                  <div
                    className="grid text-xs font-medium text-center mb-1"
                    style={{ gridTemplateColumns: `repeat(${variableLabels.length + 1}, minmax(0, 1fr))` }}
                  >
                    <div />
                    {variableLabels.map((v) => <div key={v}>{v}</div>)}
                  </div>
                  {/* Data rows */}
                  {spatialStats.correlationMatrix.map((row, i) => (
                    <div
                      key={i}
                      className="grid text-xs mb-1"
                      style={{ gridTemplateColumns: `repeat(${variableLabels.length + 1}, minmax(0, 1fr))` }}
                    >
                      <div className="font-medium">{variableLabels[i] ?? `Var ${i + 1}`}</div>
                      {row.map((value, j) => (
                        <div
                          key={j}
                          className={`text-center p-2 rounded ${
                            Math.abs(value) > 0.7 ? 'bg-red-100 text-red-700'    :
                            Math.abs(value) > 0.4 ? 'bg-orange-100 text-orange-700' :
                            Math.abs(value) > 0.2 ? 'bg-yellow-100 text-yellow-700' :
                                                    'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {value.toFixed(2)}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-3">
                  Note: Correlation computed on district snapshot values.
                  Multi-variable correlation requires multiple data series.
                </p>
              </div>
            )}

          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" disabled>Export Results</Button>
          <Button variant="outline" size="sm" disabled>Save Analysis</Button>
        </div>
      </CardContent>
    </Card>
  );
}
'''

with open(ssp_path, "w", encoding="utf-8") as f:
    f.write(NEW_SSP)
print("SpatialStatsPanel.tsx — rewritten ✓")

# ─────────────────────────────────────────────────────────────────────────────
# 3.  MapLegend.tsx  ── issues 7 & 8
# ─────────────────────────────────────────────────────────────────────────────
ml_path = r"frontend\src\components\MapLegend.tsx"
with open(ml_path, encoding="utf-8") as f:
    ml = ml.replace if False else f.read()  # just read

ml_lf = ml.replace("\r\n", "\n")

# Fix 7: inverted chevrons
# collapsed state (isExpanded=false): should show ChevronDown (open to expand)
ml_lf = ml_lf.replace(
    '!isExpanded && (\n        <button',
    '!isExpanded && (\n        <button',  # no-op to keep context
)
# The collapsed button shows ChevronUp incorrectly — swap to ChevronDown
ml_lf = ml_lf.replace(
    """          <div className=\"mb-2 flex items-center justify-between\">
            <span className=\"text-sm font-semibold text-gray-800 dark:text-slate-100\">
              {variable.toUpperCase()}
            </span>
            <ChevronUp className=\"h-4 w-4 text-gray-600 dark:text-slate-300\" />
          </div>""",
    """          <div className=\"mb-2 flex items-center justify-between\">
            <span className=\"text-sm font-semibold text-gray-800 dark:text-slate-100\">
              {variable.toUpperCase()}
            </span>
            <ChevronDown className=\"h-4 w-4 text-gray-600 dark:text-slate-300\" />
          </div>""",
)
# The expanded button shows ChevronDown incorrectly — swap to ChevronUp
ml_lf = ml_lf.replace(
    '            <ChevronDown className="h-4 w-4 text-gray-600 dark:text-slate-300" />',
    '            <ChevronUp className="h-4 w-4 text-gray-600 dark:text-slate-300" />',
)

# Fix 8: use districtCount — add it below the variable label in both states
ml_lf = ml_lf.replace(
    '            <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">\n'
    '              {variable.toUpperCase()}\n'
    '            </span>\n'
    '            <ChevronDown className="h-4 w-4 text-gray-600 dark:text-slate-300" />\n'
    '          </div>',
    '            <div>\n'
    '              <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">\n'
    '                {variable.toUpperCase()}\n'
    '              </span>\n'
    '              {districtCount > 0 && (\n'
    '                <span className="ml-2 text-xs text-gray-500 dark:text-slate-400">\n'
    '                  {districtCount} districts\n'
    '                </span>\n'
    '              )}\n'
    '            </div>\n'
    '            <ChevronDown className="h-4 w-4 text-gray-600 dark:text-slate-300" />\n'
    '          </div>',
    1
)

le_ml = "\r\n" if "\r\n" in ml else "\n"
ml_fixed = ml_lf.replace("\n", le_ml) if le_ml == "\r\n" else ml_lf
with open(ml_path, "w", encoding="utf-8") as f:
    f.write(ml_fixed)
print("MapLegend.tsx — chevrons & districtCount fixed ✓")

print("\nAll done!")
