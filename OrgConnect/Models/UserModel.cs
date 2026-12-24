using System;
using System.Collections.Generic;
using System.Linq;
using System.Web;

namespace OrgConnect.Models
{
    public class UserModel
    {
        public bool AdminMode { get; set; }
        public int UserID { get; set; }
        public int MembershipStatusID { get; set; }
        public string Status { get; set; }
        public int IsActive { get; set; }
        public DateTime? CreatedAt { get; set; }
        public int DatabaseID { get; set; }
        public string MemberID { get; set; }
        public string FName { get; set; }
        public string MName { get; set; }
        public string LName { get; set; }
        public string Username { get; set; }
        public string Email { get; set; }
        public string ContactNumber { get; set; }
        public string Password { get; set; }
        public string ConfirmPassword { get; set; }
        public string Committee { get; set; }
        public string Position { get; set; }
    }
}