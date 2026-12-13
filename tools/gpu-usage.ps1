# Raw GPU Engine times in 100 ns units. A browser can have a long-lived GPU
# process even when idle. The Node parent checks deltas between observations.
$ErrorActionPreference = 'Stop'
$gpu = [Diagnostics.PerformanceCounterCategory]::new('GPU Engine')
# Host load is separate from the per-browser GPU test. In particular,
# software WebGL tests can saturate the CPU without using a GPU engine.
$load = @{}
foreach ($entry in @(
    @('cpuPct', 'Processor', '% Processor Time', '_Total'),
    @('queue', 'System', 'Processor Queue Length', ''),
    @('availableMiB', 'Memory', 'Available MBytes', ''),
    @('pagesInSec', 'Memory', 'Pages Input/sec', '')
  )) {
  try {
    $counter = [Diagnostics.PerformanceCounter]::new($entry[1], $entry[2], $entry[3], $true)
    $null = $counter.NextValue()
    $load[$entry[0]] = $counter
  } catch {}
}
# Do a single process census in managed code. Four separate process scans
# per poll caused sampling jitter when many headless tabs were open.
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Collections.Generic;
using System.Text.RegularExpressions;
public static class PortBrowserGpu {
  static readonly Regex engines = new Regex(@"^pid_(\d+)_.*_engtype_(3D|Compute.*|Copy.*)$", RegexOptions.IgnoreCase);
  public static Dictionary<string,long> Read(PerformanceCounterCategory category) {
    var counters = category.ReadCategory()["Running Time"];
    var browsers = new HashSet<int>();
    foreach(var process in Process.GetProcesses()) {
      try {
        switch(process.ProcessName.ToLowerInvariant()) {
          case "msedge": case "chrome": case "chromium": case "firefox":
            browsers.Add(process.Id); break;
        }
      } catch(InvalidOperationException) {
        // Process disappeared after the OS snapshot.
      } finally { process.Dispose(); }
    }
    var result = new Dictionary<string,long>();
    foreach(InstanceData row in counters.Values) {
      if (row.RawValue <= 0) continue;
      var m=engines.Match(row.InstanceName);
      if(!m.Success || !browsers.Contains(int.Parse(m.Groups[1].Value)))continue;
      string key=m.Groups[1].Value;
      long value;
      result.TryGetValue(key,out value);
      result[key]=value+row.RawValue;
    }
    return result;
  }
}
'@
while ($null -ne [Console]::ReadLine()) {
  $values = @{}
  $gpuRows = [PortBrowserGpu]::Read($gpu)
  foreach($key in $gpuRows.Keys) { $values[$key] = $gpuRows[$key] }
  $machine = @{}
  foreach ($key in $load.Keys) {
    try { $machine[$key] = [Math]::Round([double]$load[$key].NextValue(), 1) } catch {}
  }
  # Keep numeric PID keys at the root for harnesses already in the queue.
  $values['machine'] = $machine
  [Console]::WriteLine(($values | ConvertTo-Json -Compress))
}

