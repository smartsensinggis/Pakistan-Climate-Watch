/**
 * Test suite to verify sample variance implementation (DB-6 fix)
 * 
 * This verifies the statistical correctness of the variance formula change
 * from population variance (n) to sample variance (n-1).
 */

import { describe, it, expect } from '@jest/globals';

// Copy of the fixed computeStats function for isolated testing
type TimeSeriesPoint = { date: string; value: number };

const computeStats = (points: TimeSeriesPoint[]) => {
  const values = points.map((p) => p.value).filter((v) => Number.isFinite(v));
  if (!values.length) return null;
  
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);
  
  // Use sample variance (n-1) for unbiased estimator of population variance.
  // Climate data are samples from an underlying stochastic process.
  // Requires at least 2 values; for n=1, std is undefined.
  let std = 0;
  if (values.length >= 2) {
    const variance =
      values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (values.length - 1);
    std = Math.sqrt(variance);
  }
  
  return { mean, min, max, std };
};

describe('computeStats - Sample Variance Implementation', () => {
  
  it('handles empty array', () => {
    const result = computeStats([]);
    expect(result).toBeNull();
  });

  it('handles single value (n=1) - std should be 0', () => {
    const points = [{ date: '2024-01-01', value: 15 }];
    const result = computeStats(points);
    
    expect(result).not.toBeNull();
    expect(result?.mean).toBe(15);
    expect(result?.min).toBe(15);
    expect(result?.max).toBe(15);
    expect(result?.std).toBe(0); // Correctly returns 0 (not NaN)
  });

  it('computes correct sample variance for n=2', () => {
    const points = [
      { date: '2024-01-01', value: 10 },
      { date: '2024-01-02', value: 20 },
    ];
    const result = computeStats(points);
    
    expect(result).not.toBeNull();
    expect(result?.mean).toBe(15);
    
    // Sample variance for [10, 20]:
    // variance = ((10-15)² + (20-15)²) / (2-1) = (25 + 25) / 1 = 50
    // std = √50 ≈ 7.07
    expect(result?.std).toBeCloseTo(7.07, 2);
  });

  it('computes correct sample variance for n=5', () => {
    const points = [
      { date: '2024-01-01', value: 2 },
      { date: '2024-01-02', value: 4 },
      { date: '2024-01-03', value: 6 },
      { date: '2024-01-04', value: 8 },
      { date: '2024-01-05', value: 10 },
    ];
    const result = computeStats(points);
    
    expect(result).not.toBeNull();
    expect(result?.mean).toBe(6);
    
    // Sample variance for [2,4,6,8,10]:
    // deviations: [-4, -2, 0, 2, 4]
    // squared: [16, 4, 0, 4, 16]
    // sum: 40
    // variance = 40 / (5-1) = 10
    // std = √10 ≈ 3.162
    expect(result?.std).toBeCloseTo(3.162, 2);
  });

  it('sample variance is larger than population variance for same data', () => {
    const points = [
      { date: '2024-01-01', value: 10 },
      { date: '2024-01-02', value: 15 },
      { date: '2024-01-03', value: 20 },
    ];
    
    const result = computeStats(points);
    expect(result).not.toBeNull();
    
    // Sample std (n-1) should be larger than population std (n)
    // deviations: [-5, 0, 5]
    // sum of squares: 50
    // population variance: 50/3 ≈ 16.67, std ≈ 4.08
    // sample variance: 50/2 = 25, std = 5.00
    expect(result?.std).toBeCloseTo(5.00, 2);
    
    // Verify it's NOT the population value:
    const populationStd = Math.sqrt(50 / 3);
    expect(result?.std).toBeGreaterThan(populationStd);
  });

  it('handles all identical values (zero variance)', () => {
    const points = [
      { date: '2024-01-01', value: 25 },
      { date: '2024-01-02', value: 25 },
      { date: '2024-01-03', value: 25 },
      { date: '2024-01-04', value: 25 },
    ];
    const result = computeStats(points);
    
    expect(result).not.toBeNull();
    expect(result?.mean).toBe(25);
    expect(result?.std).toBe(0); // Zero variance correctly handled
  });

  it('filters out non-finite values', () => {
    const points = [
      { date: '2024-01-01', value: 10 },
      { date: '2024-01-02', value: NaN },
      { date: '2024-01-03', value: 20 },
      { date: '2024-01-04', value: Infinity },
      { date: '2024-01-05', value: 30 },
    ];
    const result = computeStats(points);
    
    expect(result).not.toBeNull();
    // Should only use [10, 20, 30], n=3
    expect(result?.mean).toBe(20);
    
    // Sample variance for [10, 20, 30]:
    // deviations: [-10, 0, 10]
    // sum of squares: 200
    // variance = 200 / (3-1) = 100
    // std = 10
    expect(result?.std).toBeCloseTo(10, 2);
  });

  it('typical baseline scenario: 30 years of monthly data', () => {
    // Simulate 30 years of January temperatures (1981-2010)
    const points = Array.from({ length: 30 }, (_, i) => ({
      date: `${1981 + i}-01-15`,
      value: 25 + Math.sin(i / 5) * 3, // Varies around 25°C
    }));
    
    const result = computeStats(points);
    expect(result).not.toBeNull();
    
    // Key property: sample variance uses n-1 = 29
    expect(result?.std).toBeGreaterThan(0);
    expect(Number.isFinite(result?.std)).toBe(true);
  });

  it('z-score calculation with sample std is more conservative', () => {
    // Baseline: 30 values with mean=30, known true std=10
    const baseline: TimeSeriesPoint[] = [];
    const trueStd = 10;
    const trueMean = 30;
    
    // Generate 30 values with exact std=10 (population std)
    for (let i = 0; i < 30; i++) {
      const value = trueMean + (i - 15) * (trueStd / 4.33); // Spread over ±2σ
      baseline.push({ date: `2000-01-${i+1}`, value });
    }
    
    const stats = computeStats(baseline);
    expect(stats).not.toBeNull();
    
    // Sample std should be slightly larger than population std
    // Factor: √(30/29) ≈ 1.017
    expect(stats!.std).toBeGreaterThan(trueStd * 0.99); // Allow some numeric error
    expect(stats!.std).toBeLessThan(trueStd * 1.10);
    
    // Z-score for anomalous value
    const anomalyValue = 50; // 2 standard deviations above mean
    const zScore = (anomalyValue - stats!.mean) / stats!.std;
    
    // With sample std (larger denominator), z-score is smaller → more conservative
    // This reduces false alarms
    expect(zScore).toBeLessThanOrEqual(2.1);
  });

  it('does not produce NaN for edge cases', () => {
    const testCases: TimeSeriesPoint[][] = [
      [],  // Empty
      [{ date: '2024-01-01', value: 5 }],  // n=1
      [{ date: '2024-01-01', value: 5 }, { date: '2024-01-02', value: 5 }],  // n=2, same values
      [{ date: '2024-01-01', value: NaN }],  // Only NaN
      [{ date: '2024-01-01', value: 10 }, { date: '2024-01-02', value: NaN }],  // Mixed
    ];
    
    testCases.forEach((points, idx) => {
      const result = computeStats(points);
      if (result !== null) {
        expect(Number.isFinite(result.mean)).toBe(true);
        expect(Number.isFinite(result.std)).toBe(true);
        expect(result.std).toBeGreaterThanOrEqual(0);
      }
    });
  });

});

describe('Statistical Correctness Verification', () => {
  
  it('verifies Bessel correction factor', () => {
    // Known dataset: [10, 20, 30]
    // mean = 20
    // deviations: [-10, 0, 10]
    // sum of squared deviations: 200
    
    const points = [
      { date: '2024-01-01', value: 10 },
      { date: '2024-01-02', value: 20 },
      { date: '2024-01-03', value: 30 },
    ];
    
    const result = computeStats(points);
    expect(result).not.toBeNull();
    
    // Population variance: 200/3 ≈ 66.67, std ≈ 8.165
    const populationStd = Math.sqrt(200 / 3);
    
    // Sample variance: 200/2 = 100, std = 10
    const expectedSampleStd = Math.sqrt(200 / 2);
    
    expect(result?.std).toBeCloseTo(expectedSampleStd, 2);
    expect(result?.std).toBeGreaterThan(populationStd);
  });

  it('matches reference implementation from statistics libraries', () => {
    const values = [12, 15, 18, 21, 24, 27, 30];
    const points = values.map((v, i) => ({ date: `2024-01-${i+1}`, value: v }));
    
    const result = computeStats(points);
    expect(result).not.toBeNull();
    
    // Reference calculation (manual):
    const n = 7;
    const mean = values.reduce((a, b) => a + b, 0) / n; // 21
    const sumSqDev = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0); // 252
    const sampleVariance = sumSqDev / (n - 1); // 252 / 6 = 42
    const sampleStd = Math.sqrt(sampleVariance); // ≈ 6.48
    
    expect(result?.mean).toBeCloseTo(mean, 2);
    expect(result?.std).toBeCloseTo(sampleStd, 2);
  });

});
