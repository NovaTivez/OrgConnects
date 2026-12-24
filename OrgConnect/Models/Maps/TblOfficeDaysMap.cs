using OrgConnect.Models.Tables;
using System.Data.Entity.ModelConfiguration;

namespace OrgConnect.Models.Maps
{
    public class TblOfficeDaysMap : EntityTypeConfiguration<TblOfficeDaysModel>
    {
        public TblOfficeDaysMap()
        {
            HasKey(x => x.dayID);
            ToTable("tbl_office_days");
        }
    }
}
