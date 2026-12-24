using OrgConnect.Models.Tables;
using System.Data.Entity.ModelConfiguration;

namespace OrgConnect.Models.Maps
{
    public class TblActivityLogsMap : EntityTypeConfiguration<TblActivityLogsModel>
    {
        public TblActivityLogsMap()
        {
            HasKey(x => x.logID);
            ToTable("tbl_activity_logs");
        }
    }
}
