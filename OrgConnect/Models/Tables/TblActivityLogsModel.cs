using System;

namespace OrgConnect.Models.Tables
{
    public class TblActivityLogsModel
    {
        public int logID { get; set; }
        public int userID { get; set; }
        public string actionDescription { get; set; }
        public DateTime createdAt { get; set; }
        public DateTime updatedAt { get; set; }
    }
}
