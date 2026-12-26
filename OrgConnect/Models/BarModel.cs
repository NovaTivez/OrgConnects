using System.Collections.Generic;

namespace OrgConnect.Models
{
    public class BarModel
    {
        public List<string> BarLabel { get; set; }
        public List<string> BarSeries { get; set; }
        public List<List<int>> BarData { get; set; }
    }
}