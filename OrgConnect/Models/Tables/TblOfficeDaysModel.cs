using System;

namespace OrgConnect.Models.Tables
{
    public class TblOfficeDaysModel
    {
        public int dayID { get; set; }
        public string dayName { get; set; }
        public DateTime createdAt { get; set; }
        public DateTime updatedAt { get; set; }
    }
}