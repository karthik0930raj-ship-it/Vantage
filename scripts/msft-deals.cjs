const sf = 'https://www.salesforce.com/news/press-releases/'
const ibm = 'https://newsroom.ibm.com/'
const sec = 'https://www.sec.gov/Archives/edgar/data/'

// Announcement EV and reported revenue in USD millions. Interim pairs are current and prior YTD.
module.exports = [
  {
    target:'MuleSoft', buyer:'Salesforce', date:'2018-03-20', end:'2017-12-31',
    ev:6500, fy:296.456, fit:'API integration • Azure Logic Apps',
    release:sf+'2018/03/20/salesforce-signs-definitive-agreement-to-acquire-mulesoft/',
    annual:sec+'1374684/000137468418000006/mule10-k12312017.htm'
  },
  {
    target:'Red Hat', buyer:'IBM', date:'2018-10-28', end:'2018-08-31',
    ev:34000, fy:2920.5, ytd:[1636.277,1400.151], fit:'Hybrid cloud • Azure Arc',
    release:'https://uk.newsroom.ibm.com/2018-10-28-IBM-To-Acquire-Red-Hat-Completely-Changing-The-Cloud-Landscape-And-Becoming-Worlds-1-Hybrid-Cloud-Provider',
    annual:sec+'1087423/000119312519181218/d749698ddef14a1.pdf#page=9',
    interim:sec+'1087423/000115752318001953/a51869024_ex991.htm'
  },
  {
    target:'Tableau', buyer:'Salesforce', date:'2019-06-10', end:'2019-03-31',
    ev:15700, fy:1155.352, ytd:[282.460,246.207], fit:'Analytics • Power BI',
    release:sf+'2019/06/10/salesforce-signs-definitive-agreement-to-acquire-tableau/',
    annual:sec+'1303652/000130365219000007/a10k2018.htm',
    interim:sec+'1303652/000130365219000011/a991-01q12019.htm'
  },
  {
    target:'HashiCorp', buyer:'IBM', date:'2024-04-24', end:'2024-01-31',
    ev:6400, fy:583.1, fit:'Infrastructure automation • Azure deployment',
    release:ibm+'2024-04-24-IBM-to-Acquire-HashiCorp-Inc-Creating-a-Comprehensive-End-to-End-Hybrid-Cloud-Platform',
    annual:sec+'1720671/000114036124025948/ny20021845x1_def14a.htm'
  },
  {
    target:'Confluent', buyer:'IBM', date:'2025-12-08', end:'2025-09-30',
    ev:11000, fy:963.642, ytd:[851.929,702.422], fit:'Event streaming • Azure Event Hubs',
    release:ibm+'2025-12-08-ibm-to-acquire-confluent-to-create-smart-data-platform-for-enterprise-generative-ai',
    annual:sec+'1699838/000095017025057435/2024_ars.pdf#page=170',
    interim:sec+'1699838/000169983825000013/cflt-20250930.htm'
  }
]
